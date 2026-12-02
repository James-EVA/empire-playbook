(function () {
  'use strict';
  const CFG = Object.assign({ supabaseUrl: '', supabaseKey: '', ownerEmail: 'james@processperfect.com.au', ownerName: 'James Russell', viewerEmails: ['juno@processperfect.com.au'] }, window.EPB_CONFIG || {});
  // viewers (30 Nov): read-only access. the database enforces it (RLS select-only for epb_private.viewers); the UI just hides edit controls.
  let VIEWER = false;
  const WRITE_ACTS = ['toggle', 'newcommit', 'delcommit', 'newsession', 'newentry', 'newrole', 'delrole', 'snapshot', 'actions2commit', 'libtoday'];
  const { FORMS, PAGES, ENTRIES, ROLE, PILLARS, BOOK } = window.EPB_DEFS;
  const TABLES = ['sessions', 'forms', 'commitments', 'pages', 'entries', 'pillar_snapshots', 'role_sheets'];
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const S = {}; TABLES.forEach(t => S[t] = []);
  let store, sb = null;

  // ---------- time ----------
  const TZ = { here: localStorage.getItem('epb:tz') || 'Asia/Manila', coach: 'Australia/Melbourne' };
  const TZL = { 'Asia/Manila': 'PHT', 'Australia/Melbourne': 'AEDT', 'Australia/Sydney': 'AEDT', 'America/Los_Angeles': 'PT', 'America/New_York': 'ET', 'Australia/Brisbane': 'AEST' };
  const fmt = (iso, tz, o) => iso ? new Intl.DateTimeFormat('en-AU', Object.assign({ timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }, o || {})).format(new Date(iso)).replace(/,/g, '') : '';
  const fmtD = (iso, tz) => iso ? new Intl.DateTimeFormat('en-AU', { timeZone: tz || TZ.here, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso)).replace(/,/g, '') : '';
  const fmtT = (iso, tz) => iso ? new Intl.DateTimeFormat('en-AU', { timeZone: tz || TZ.here, hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '';
  const both = iso => iso ? `${fmt(iso, TZ.here)} ${TZL[TZ.here] || ''} · ${fmtT(iso, TZ.coach)} ${TZL[TZ.coach]}` : '';
  const dayKey = iso => new Intl.DateTimeFormat('en-CA', { timeZone: TZ.here }).format(new Date(iso));
  const toInput = iso => { if (!iso) return ''; const d = new Date(iso); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const fromInput = v => v ? new Date(v).toISOString() : null;
  const now = () => new Date(window.EPB_NOW || Date.now());

  // ---------- row identity ----------
  // pages (and per-session forms) are read once at boot. a row added after that is missing from memory.
  // opening must use the stored row, and a blank insert must never update it: unique (owner_id, key) is pages_owner_id_key_key.
  function isDup(e) {
    if (!e) return false;
    if (e.code === '23505') return true;
    return /duplicate key/i.test(String(e.message || e.details || ''));
  }
  function isEmptyPayload(data) {
    return !data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0;
  }
  function sameRow(t, a, b) {
    if (a.id && a.id === b.id) return true;
    if (t === 'pages') return a.key === b.key;
    if (t === 'forms') return a.session_id === b.session_id && a.kind === b.kind;
    return false;
  }
  function remember(t, row) {
    S[t] = S[t].filter(r => !sameRow(t, r, row));
    S[t].push(row);
    return row;
  }
  async function readMatch(t, row) {
    let q = sb.from(t).select('*');
    if (t === 'pages') { if (!row.key) return null; q = q.eq('key', row.key); }
    else if (t === 'forms') { if (!row.session_id || !row.kind) return null; q = q.eq('session_id', row.session_id).eq('kind', row.kind); }
    else return null;
    const { data, error } = await q.limit(1);
    if (error) throw error;
    return (data && data[0]) || null;
  }
  async function lookup(t, row) {
    if (!sb) return { ok: false, found: null };
    try { return { ok: true, found: await readMatch(t, row) }; }
    catch (e) { console.error(e); return { ok: false, found: null }; }
  }
  async function insertFresh(t, row) {
    if (!(sb && store === Remote)) {
      try { return await store.put(t, row); }
      catch (e) { console.error(e); toast('save failed: ' + (e.message || e)); return remember(t, row); }
    }
    const { data, error } = await sb.from(t).insert(row).select().single();
    if (!error) return remember(t, data || row);
    console.error(error);
    toast('save failed: ' + (error.message || 'save failed'));
    if (isDup(error)) {
      try { const found = await readMatch(t, row); if (found) return remember(t, found); }
      catch (e) { console.error(e); }
    }
    return remember(t, row);
  }
  // prefer the database row. a blank or different-id copy in memory must not become the one we save.
  async function ensureRow(t, match, blank) {
    const cached = () => S[t].find(match);
    if (sb) {
      const looked = await lookup(t, blank);
      if (looked.ok && looked.found) {
        const have = cached();
        // database row is the one that exists. keep unsaved local answers only when nothing is stored yet.
        if (have && hasText(have.data) && !hasText(looked.found.data)) { looked.found.data = have.data; return remember(t, looked.found); }
        return remember(t, looked.found);
      }
      const have = cached();
      if (have && !looked.ok) return have;
      // the read succeeded and nothing is stored. a memory row with answers is a save that never landed.
      if (have && hasText(have.data)) return insertFresh(t, have);
    } else {
      const have = cached();
      if (have) return have;
    }
    return insertFresh(t, blank);
  }

  // ---------- stores ----------
  const Local = {
    name: 'local',
    async load() { TABLES.forEach(t => S[t] = JSON.parse(localStorage.getItem('epb:' + t) || '[]')); },
    async put(t, row) { const a = S[t]; const i = a.findIndex(r => r.id === row.id); i < 0 ? a.push(row) : (a[i] = row); localStorage.setItem('epb:' + t, JSON.stringify(a)); return row; },
    async patch(t, row, patch) { applyPatch(row, patch); return this.put(t, row); },
    async del(t, id) { S[t] = S[t].filter(r => r.id !== id); localStorage.setItem('epb:' + t, JSON.stringify(S[t])); },
    async bulk(t, rows) { for (const r of rows) await this.put(t, r); }
  };
  const Remote = {
    name: 'supabase',
    async load() { for (const t of TABLES) { const { data, error } = await sb.from(t).select('*'); if (error) throw error; S[t] = data; } },
    async put(t, row) {
      // creates only. edits go through patch(), which cannot replace keys the app did not change.
      if ((t === 'pages' || t === 'forms') && row && isEmptyPayload(row.data)) {
        try { const found = await readMatch(t, row); if (found && !isEmptyPayload(found.data)) return remember(t, found); }
        catch (e) { console.error(e); }
      }
      const { data, error } = await sb.from(t).insert(row).select().single();
      if (error) { toast('save failed: ' + error.message); throw error; }
      const a = S[t]; const i = a.findIndex(r => r.id === row.id); i < 0 ? a.push(data) : (a[i] = data); return data;
    },
    async patch(t, row, patch) {
      const { data, error } = await sb.rpc('epb_merge_save', { p_table: t, p_id: row.id, p_patch: patch });
      if (error) { toast('save failed: ' + error.message); throw error; }
      adoptServerRow(row, data, pending[t + '\0' + row.id]);
      return data;
    },
    async del(t, id) { const { error } = await sb.from(t).delete().eq('id', id); if (error) throw error; S[t] = S[t].filter(r => r.id !== id); },
    async bulk(t, rows) { if (!rows.length) return; const { data, error } = await sb.from(t).insert(rows).select(); if (error) throw error; S[t] = S[t].concat(data); }
  };
  // read-only store for viewers: keeps in-memory placeholders (e.g. an empty form page) but never writes to the database.
  const ReadOnly = {
    name: 'read-only',
    load: () => Remote.load(),
    async put(t, row) { const a = S[t]; if (!a.some(r => r.id === row.id)) a.push(row); return row; },
    async patch(t, row, patch) { applyPatch(row, patch); return row; },
    async del() { toast('read-only: viewing ' + CFG.ownerName.split(' ')[0] + '\'s playbook'); },
    async bulk() {}
  };
  function lockForViewer() {
    if (!VIEWER) return;
    const app = $('#app');
    app.querySelectorAll('input, textarea, select').forEach(el => { if (el.id !== 'tzsel' && el.id !== 'sesswitch') { el.disabled = true; el.readOnly = true; } });
    app.querySelectorAll('[data-addrow], [data-rate], [data-libchk], [data-act-status]').forEach(el => { el.style.pointerEvents = 'none'; if (el.matches('[data-addrow]')) el.style.display = 'none'; });
    app.querySelectorAll('[data-act]').forEach(el => { if (WRITE_ACTS.includes(el.dataset.act)) el.style.display = 'none'; });
    app.querySelectorAll('a.tag').forEach(el => { if (el.textContent.trim() === 'edit') el.textContent = 'view'; });
  }
  function viewerBanner() {
    if (document.getElementById('robanner')) return;
    const b = document.createElement('div'); b.id = 'robanner';
    b.style.cssText = 'background:#fff4d6;color:#5a4200;border-bottom:1px solid #e8d49a;padding:8px 14px;font-size:13px;text-align:center';
    b.textContent = 'viewing ' + CFG.ownerName.split(' ')[0] + '\'s playbook (read-only)';
    const top = $('#top'); top.parentNode.insertBefore(b, top.nextSibling);
  }
  const timers = {};
  const pending = {};
  function applyPatch(row, patch) {
    if (!row || !patch) return;
    if (patch.data) {
      if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) row.data = {};
      Object.assign(row.data, patch.data);
    }
    Object.keys(patch).forEach(k => { if (k !== 'data') row[k] = patch[k]; });
  }
  function adoptServerRow(row, fresh, pend) {
    if (!row || !fresh) return;
    if (fresh.data && typeof fresh.data === 'object' && !Array.isArray(fresh.data)) {
      if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) row.data = {};
      Object.keys(fresh.data).forEach(k => {
        if (pend && pend.data && Object.prototype.hasOwnProperty.call(pend.data, k)) return;
        row.data[k] = fresh.data[k];
      });
    }
    Object.keys(fresh).forEach(k => {
      if (k === 'data') return;
      if (pend && Object.prototype.hasOwnProperty.call(pend, k)) return;
      row[k] = fresh[k];
    });
  }
  function fieldPatch(cur, k) {
    if (cur.obj === cur.row.data) return { data: { [k]: cur.obj[k] } };
    return { [k]: cur.obj[k] };
  }
  function saveSoon(t, row, patch) {
    if (VIEWER || !patch) return;
    const key = t + '\0' + row.id;
    const acc = pending[key] || (pending[key] = {});
    if (patch.data) acc.data = Object.assign(acc.data || {}, patch.data);
    Object.keys(patch).forEach(k => { if (k !== 'data') acc[k] = patch[k]; });
    clearTimeout(timers[key]);
    timers[key] = setTimeout(async () => {
      const send = pending[key];
      delete pending[key];
      if (!send) return;
      try { await store.patch(t, row, send); flash(); }
      catch (e) {
        console.error(e);
        const again = pending[key] || (pending[key] = {});
        if (send.data) again.data = Object.assign({}, send.data, again.data || {});
        Object.keys(send).forEach(k => { if (k !== 'data' && !Object.prototype.hasOwnProperty.call(again, k)) again[k] = send[k]; });
      }
    }, 500);
  }
  let refreshTimer = 0;
  async function refreshFromServer() {
    if (!sb || store !== Remote) return;
    for (const t of ['pages', 'forms', 'entries', 'commitments', 'sessions', 'role_sheets']) {
      const { data, error } = await sb.from(t).select('*');
      if (error || !Array.isArray(data)) continue;
      data.forEach(fresh => {
        const row = S[t].find(r => r.id === fresh.id);
        if (!row) { S[t].push(fresh); return; }
        adoptServerRow(row, fresh, pending[t + '\0' + row.id]);
      });
    }
  }
  function scheduleRefresh() {
    if (!sb || store !== Remote) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => { refreshFromServer().catch(e => console.error(e)); }, 300);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleRefresh(); });
  window.addEventListener('focus', scheduleRefresh);
  function flash() { const el = $('#savedflag'); if (el) { el.textContent = 'saved'; setTimeout(() => el.textContent = '', 1200); } }
  function toast(m) { const el = document.createElement('div'); el.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#111;color:#fff;padding:10px 14px;border-radius:10px;z-index:40;font-size:14px;max-width:90vw;text-align:center'; el.textContent = m; document.body.appendChild(el); setTimeout(() => el.remove(), 2600); return el; }

  async function seedIfEmpty() {
    if (VIEWER || S.sessions.length) return;
    if (store === Remote) { // first synced sign-in: move anything typed in local mode up to the cloud instead of seeding
      const local = {}; TABLES.forEach(t => local[t] = JSON.parse(localStorage.getItem('epb:' + t) || '[]'));
      if (local.sessions.length) { for (const t of TABLES) await store.bulk(t, local[t].map(r => { const x = Object.assign({}, r); delete x.owner_id; return x; })); TABLES.forEach(t => localStorage.removeItem('epb:' + t)); return; }
    }
    const seed = window.EPB_SEED(uuid);
    for (const t of ['sessions', 'forms', 'commitments']) await store.bulk(t, seed[t]);
  }

  // ---------- helpers ----------
  const sessionsSorted = () => S.sessions.slice().sort((a, b) => a.number - b.number);
  const nextSession = () => sessionsSorted().find(s => s.status === 'booked' && new Date(s.starts_at) > new Date(now() - 3600e3));
  const formFor = (sid, kind) => S.forms.find(f => f.session_id === sid && f.kind === kind);
  async function ensureForm(sid, kind) {
    const s = S.sessions.find(x => x.id === sid);
    return ensureRow('forms', f => f.session_id === sid && f.kind === kind, {
      id: uuid(), session_id: sid, kind, data: {}, status: 'draft',
      due_at: kind === 'return_to_coach' && s ? new Date(new Date(s.starts_at) - 864e5).toISOString() : null
    });
  }
  const pageRow = key => S.pages.find(p => p.key === key);
  async function ensurePage(key) {
    return ensureRow('pages', p => p.key === key, { id: uuid(), key, data: {} });
  }
  const isDone = c => c.status === 'done';
  function dueTag(iso, done) {
    if (done) return '<span class="pill done">done</span>';
    if (!iso) return '';
    const h = (new Date(iso) - now()) / 36e5;
    if (h < 0) return '<span class="pill late">overdue</span>';
    if (h < 48) return '<span class="pill soon">due ' + esc(fmtD(iso)) + '</span>';
    return '<span class="pill">due ' + esc(fmtD(iso)) + '</span>';
  }
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

  // ---------- generic field renderer ----------
  function fieldHTML(f, obj, path) {
    if (f.type === 'head') return `<h2>${esc(f.label)}</h2>`;
    const id = path + f.k, v = obj[f.k];
    if (f.type === 'rows') {
      const rows = Array.isArray(v) ? v.slice() : [];
      while (rows.length < (f.min || 1)) rows.push({});
      return `<label class="f">${esc(f.label)}</label><div class="rows" data-rows="${esc(f.k)}">` + rows.map((r, i) =>
        `<div class="r">${f.cols.map(c => `<div><span class="muted">${esc(c.label)}</span>${inputHTML(c, r[c.k], `data-row="${esc(f.k)}" data-i="${i}" data-c="${esc(c.k)}"`)}</div>`).join('')}</div>`).join('') +
        `<button class="btn ghost sm" data-addrow="${esc(f.k)}">+ add row</button></div>`;
    }
    if (f.check) return `<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><div class="chk ${v ? 'on' : ''}" data-libchk="${esc(f.k)}">${v ? '✓' : ''}</div><div class="sp">${esc(f.label)}</div><input style="width:150px" type="date" data-k="${esc(f.k)}" value="${esc(v || '')}"></div>`;
    return `<label class="f" for="${esc(id)}">${esc(f.label)}</label>${f.hint ? `<div class="muted">${esc(f.hint)}</div>` : ''}${inputHTML(f, v, `id="${esc(id)}" data-k="${esc(f.k)}"`)}`;
  }
  function inputHTML(f, v, attrs) {
    if (f.type === 'area') return `<textarea ${attrs}>${esc(v || '')}</textarea>`;
    if (f.type === 'select') return `<select ${attrs}>${f.options.map(o => `<option ${o === (v || '') ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    return `<input type="${f.type === 'date' ? 'date' : f.type === 'num' ? 'number' : 'text'}" ${attrs} value="${esc(v || '')}">`;
  }
  const allFields = def => def.fields || (def.groups || []).flatMap(g => g.fields);
  function formBody(def) {
    if (def.fields) return def.fields.map(f => fieldHTML(f, CUR.obj, 'f_')).join('');
    return def.groups.map(g => `<h2>${esc(g.group)}</h2><div class="card">${g.fields.map(f => fieldHTML(f, CUR.obj, 'f_')).join('')}</div>`).join('');
  }
  let CUR = null; // {table,row,obj,def}
  function bindEditor(rerender) {
    const app = $('#app');
    app.oninput = e => {
      const t = e.target;
      if (t.id === 'sesswitch') { location.hash = '#wb/' + t.dataset.page + '/' + t.value; return; }
      if (!CUR) return;
      let edited;
      if (t.dataset.row) { edited = t.dataset.row; const i = +t.dataset.i; const arr = Array.isArray(CUR.obj[edited]) ? CUR.obj[edited] : (CUR.obj[edited] = []); while (arr.length <= i) arr.push({}); arr[i][t.dataset.c] = t.value; }
      else if (t.dataset.k) { edited = t.dataset.k; CUR.obj[edited] = t.value; }
      else return;
      noteEdit();
      saveSoon(CUR.table, CUR.row, fieldPatch(CUR, edited));
    };
    app.onchange = app.oninput;
    app.onclick = e => {
      const a = e.target.closest('[data-addrow]'); if (a && CUR) { const k = a.dataset.addrow; const arr = Array.isArray(CUR.obj[k]) ? CUR.obj[k] : (CUR.obj[k] = []); const f = allFields(CUR.def).find(x => x.k === k); while (arr.length < (f.min || 1)) arr.push({}); arr.push({}); noteEdit(); saveSoon(CUR.table, CUR.row, fieldPatch(CUR, k)); rerender(); return; }
      const lc = e.target.closest('[data-libchk]'); if (lc && CUR) { const k = lc.dataset.libchk; CUR.obj[k] = CUR.obj[k] ? '' : dayKey(now().toISOString()); noteEdit(); saveSoon(CUR.table, CUR.row, fieldPatch(CUR, k)); rerender(); return; }
      const r = e.target.closest('[data-rate]'); if (r && CUR) { const [k, n] = r.dataset.rate.split(':'); CUR.obj[k + '_rating'] = +n; noteEdit(); saveSoon(CUR.table, CUR.row, fieldPatch(CUR, k + '_rating')); rerender(); return; }
      const act = e.target.closest('[data-act]'); if (act) { if (VIEWER && WRITE_ACTS.includes(act.dataset.act)) return toast('read-only'); ACTIONS[act.dataset.act](act.dataset, act); }
    };
  }

  // ---------- views ----------
  const V = {};
  V.today = () => {
    const ns = nextSession();
    const prior = ns ? sessionsSorted().filter(s => s.number < ns.number).pop() : null;
    const cs = S.commitments.filter(c => !ns || !prior || c.session_id === prior.id);
    const done = cs.filter(isDone).length;
    const rtc = ns && formFor(ns.id, 'return_to_coach');
    const days = ns ? Math.ceil((new Date(ns.starts_at) - now()) / 864e5) : 0;
    const upcoming = S.commitments.filter(c => !isDone(c) && c.status !== 'dropped').sort((a, b) => (a.slot_start || a.due_at || '9').localeCompare(b.slot_start || b.due_at || '9'));
    const byDay = {}; upcoming.forEach(c => { const k = c.slot_start ? dayKey(c.slot_start) : 'unscheduled'; (byDay[k] = byDay[k] || []).push(c); });
    return `<h1>${VIEWER ? esc(CFG.ownerName.split(' ')[0].toLowerCase()) + '\'s week.' : 'hey james.'}</h1>
    ${ns ? `<div class="card hero"><div class="muted">NEXT SESSION ${ns.number} · ${esc(ns.coach)}</div><div class="big">${esc(both(ns.starts_at))}</div>
      <div class="muted">${days > 0 ? days + ' day' + (days > 1 ? 's' : '') + ' to go' : 'today'} · ${esc(ns.notes || '')}</div>
      <div style="margin:12px 0 6px" class="row"><span class="sp">commitments done</span><b>${done}/${cs.length}</b></div><div class="bar"><i style="width:${pct(done, cs.length)}%"></i></div>
      <div class="row" style="margin-top:12px"><a class="btn" href="#wb/p48/${ns.id}">open p48</a><a class="btn ghost" href="#session/${ns.id}">session</a></div></div>` : '<div class="card">no session booked. add one in sessions.</div>'}
    ${rtc ? `<div class="card"><div class="row"><b class="sp">RETURN TO COACH (p48)</b>${rtc.status === 'sent_by_james' ? '<span class="pill done">sent</span>' : dueTag(rtc.due_at)}</div>
      <div class="muted">due ${esc(both(rtc.due_at))}. fill it, make the PDF, you send it on WhatsApp.</div></div>` : ''}
    <h2>this week</h2><div class="card">${Object.keys(byDay).sort().map(k => `<div class="muted" style="margin-top:8px;font-weight:700">${k === 'unscheduled' ? 'no slot yet' : esc(fmtD(byDay[k][0].slot_start))}</div>${byDay[k].map(itemHTML).join('')}`).join('') || '<p class="muted">all clear.</p>'}</div>
    <div class="row"><a class="btn ghost" href="#progress">progress</a><a class="btn ghost" href="#settings">settings</a></div>`;
  };
  function itemHTML(c) {
    return `<div class="item ${isDone(c) ? 'isdone' : ''}"><div class="chk ${isDone(c) ? 'on' : ''}" data-act="toggle" data-id="${c.id}">${isDone(c) ? '✓' : ''}</div>
      <div class="sp"><div class="t">${esc(c.title)}</div><div class="muted">${esc(c.who)}${c.slot_start ? ' · ' + esc(fmtT(c.slot_start)) + (c.slot_end ? '-' + esc(fmtT(c.slot_end)) : '') + ' ' + (TZL[TZ.here] || '') : ''}</div></div>
      <div>${dueTag(c.due_at, isDone(c))}<div style="text-align:right"><a class="tag" href="#commit/${c.id}">edit</a></div></div></div>`;
  }
  V.commitments = () => {
    const groups = sessionsSorted().map(s => ({ s, cs: S.commitments.filter(c => c.session_id === s.id).sort((a, b) => a.sort - b.sort) }));
    const loose = S.commitments.filter(c => !c.session_id);
    return `<h1>commitments</h1><p class="muted pad" style="padding-top:0">The checklist of what you said you'd do. The handbook itself is in the workbook.</p><div class="row"><button class="btn" data-act="newcommit">+ add commitment</button><a class="btn ghost" href="#week">this week</a><a class="btn ghost" href="#book">workbook</a></div>` +
      groups.filter(g => g.cs.length).map(g => `<h2>from session ${g.s.number} · ${esc(fmtD(g.s.starts_at))} · ${g.cs.filter(isDone).length}/${g.cs.length} done</h2><div class="card">${g.cs.map(itemHTML).join('')}</div>`).join('') +
      (loose.length ? `<h2>other</h2><div class="card">${loose.map(itemHTML).join('')}</div>` : '');
  };
  V.commit = id => {
    const c = S.commitments.find(x => x.id === id); if (!c) return '<p>not found</p>';
    CUR = null;
    return `<h1>edit commitment</h1><div class="card" id="cedit" data-id="${c.id}">
      <label class="f">What</label><input data-ck="title" value="${esc(c.title)}">
      <label class="f">Who</label><select data-ck="who">${['James', 'Jayde', 'Virtual CFO', 'Sales assistant', 'Fama', 'Team'].concat(['James', 'Jayde', 'Virtual CFO', 'Sales assistant', 'Fama', 'Team'].includes(c.who) ? [] : [c.who]).map(o => `<option ${o === c.who ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
      <div class="grid2"><div><label class="f">Slot start</label><input type="datetime-local" data-ck="slot_start" value="${esc(toInput(c.slot_start))}"></div><div><label class="f">Slot end</label><input type="datetime-local" data-ck="slot_end" value="${esc(toInput(c.slot_end))}"></div></div>
      <label class="f">Due</label><input type="datetime-local" data-ck="due_at" value="${esc(toInput(c.due_at))}">
      <label class="f">Status</label><select data-ck="status">${['todo', 'scheduled', 'doing', 'done', 'dropped'].map(o => `<option ${o === c.status ? 'selected' : ''}>${o}</option>`).join('')}</select>
      <label class="f">Session</label><select data-ck="session_id"><option value="">none</option>${sessionsSorted().map(s => `<option value="${s.id}" ${s.id === c.session_id ? 'selected' : ''}>session ${s.number}</option>`).join('')}</select>
      <label class="f">Source (what was promised)</label><input data-ck="source" value="${esc(c.source || '')}">
      <label class="f">Notes</label><textarea data-ck="notes">${esc(c.notes || '')}</textarea>
      <div class="row" style="margin-top:12px"><a class="btn" href="#commitments">done</a><span id="savedflag" class="saved"></span><span class="sp"></span><button class="btn ghost sm" data-act="delcommit" data-id="${c.id}">delete</button></div></div>`;
  };
  V.sessions = () => `<h1>sessions</h1><div class="row"><button class="btn" data-act="newsession">+ book a session</button></div><div class="card list">` +
    sessionsSorted().map(s => { const cs = S.commitments.filter(c => c.session_id === s.id); return `<a class="li" href="#session/${s.id}"><div><b>session ${s.number}</b> <span class="pill ${s.status === 'done' ? 'done' : ''}">${s.status}</span><div class="muted">${esc(both(s.starts_at))}</div></div><div class="tag">${cs.length ? cs.filter(isDone).length + '/' + cs.length + ' done' : ''} ›</div></a>`; }).join('') + '</div>';
  V.session = id => {
    const s = S.sessions.find(x => x.id === id); if (!s) return '<p>not found</p>';
    CUR = null;
    const f = k => { const r = formFor(s.id, k); const d = FORMS[k]; const id = ({ session_focus_plan: 'p46', reflection: 'p47', return_to_coach: 'p48' })[k]; return `<a class="li" href="#wb/${id}/${s.id}"><div><b>${esc(d.title)}</b> <span class="tag">${d.page}</span><div class="muted">${esc(d.when)}${r && r.due_at ? ' · due ' + esc(both(r.due_at)) : ''}</div></div><div>${r ? (r.status === 'sent_by_james' ? '<span class="pill done">sent</span>' : r.status === 'ready' ? '<span class="pill soon">ready</span>' : '<span class="pill">draft</span>') : '<span class="pill">new</span>'}</div></a>`; };
    return `<h1>session ${s.number}</h1><div class="card hero"><div class="big">${esc(both(s.starts_at))}</div><div class="muted">${esc(s.coach)} · ${s.minutes} min · ${s.status}</div></div>
      <h2>before</h2><div class="card list">${f('return_to_coach')}</div>
      <h2>during / after</h2><div class="card list">${f('session_focus_plan')}${f('reflection')}</div>
      <h2>packs (PDF, you send)</h2><div class="card row"><button class="btn" data-act="pack" data-sid="${s.id}" data-pack="pre">pre-session pack</button><button class="btn" data-act="pack" data-sid="${s.id}" data-pack="post">post-session pack</button></div>
      <h2>details</h2><div class="card" id="sedit" data-id="${s.id}">
      <div class="grid2"><div><label class="f">Starts</label><input type="datetime-local" data-sk="starts_at" value="${esc(toInput(s.starts_at))}"></div><div><label class="f">Status</label><select data-sk="status">${['booked', 'done', 'cancelled'].map(o => `<option ${o === s.status ? 'selected' : ''}>${o}</option>`).join('')}</select></div></div>
      <label class="f">Notes</label><textarea data-sk="notes">${esc(s.notes || '')}</textarea>
      ${Object.entries(s.links || {}).map(([k, u]) => `<div class="muted">${esc(k)}: <a href="${esc(u)}" target="_blank" rel="noopener">open</a></div>`).join('')}<span id="savedflag" class="saved"></span></div>`;
  };
  V.form = (sid, kind) => {
    const s = S.sessions.find(x => x.id === sid); const r = formFor(sid, kind); const def = FORMS[kind];
    if (!s || !r) return '<p>loading…</p>';
    CUR = { table: 'forms', row: r, obj: r.data, def };
    return `<h1>${esc(def.title)}</h1><div class="muted pad" style="padding-top:0">${def.page} · session ${s.number} · ${esc(both(s.starts_at))}${r.due_at ? '<br>due ' + esc(both(r.due_at)) : ''}</div>
      <div class="card"><div class="muted">NAME</div><b>${esc(CFG.ownerName)}</b>${def.fields ? formBody(def) : ''}</div>${def.groups ? formBody(def) : ''}
      ${kind === 'session_focus_plan' ? '<div class="card"><button class="btn ghost" data-act="actions2commit" data-sid="' + sid + '">turn these actions into commitments</button></div>' : ''}
      <div class="card row"><button class="btn" data-act="pdf" data-fid="${r.id}">make PDF</button>
      <select data-act-status data-fid="${r.id}" style="width:auto">${[['draft', 'draft'], ['ready', 'ready'], ['sent_by_james', 'i sent it']].map(([v, l]) => `<option value="${v}" ${v === r.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span id="savedflag" class="saved"></span></div><p class="muted pad">the app never sends. you send the PDF to MarieCris (WhatsApp or email).</p>`;
  };
  function hasText(v) {
    if (v == null || v === '') return false;
    if (Array.isArray(v)) return v.some(hasText);
    if (typeof v === 'object') return Object.keys(v).some(k => k.charAt(0) !== '_' && hasText(v[k]));
    return String(v).trim() !== '';
  }
  function pageHas(spec) {
    if (spec.store === 'page') {
      const data = (pageRow(spec.key) || {}).data || {};
      if (spec.fields) return spec.fields.some(f => f.k && hasText(data[f.k]));
      if (spec.special === 'library') return PAGES.library.fields.some(f => hasText(data[f.k]));
      if (spec.special === 'vision') return (data.goals || []).some(g => hasText(g.goal) || hasText(g.pillar) || hasText(g.by));
      if (spec.special === 'gratitude') return (data.goals || []).some(g => hasText(g.achieved) || hasText(g.gratitude));
      if (spec.special === 'pillars') {
        const list = spec.half === 'second' ? PILLARS.slice(4) : PILLARS.slice(0, 4);
        return list.some(([k]) => hasText(data[k + '_sentence']) || data[k + '_rating'] || hasText(data[k + '_daily']) || hasText(data[k + '_weekly']) || hasText(data[k + '_monthly']));
      }
      return hasText(data);
    }
    if (spec.store === 'form') return S.forms.some(f => f.kind === spec.kind && hasText(f.data));
    if (spec.store === 'entries') return S.entries.some(e => e.kind === spec.kind && hasText(e.data));
    return false;
  }
  function defaultSid(kind) {
    const list = sessionsSorted();
    if (!list.length) return null;
    if (kind === 'return_to_coach') { const n = nextSession(); if (n) return n.id; }
    if (kind === 'reflection' || kind === 'session_focus_plan') {
      const past = list.filter(s => s.status === 'done' || new Date(s.starts_at) <= now());
      if (past.length) return past[past.length - 1].id;
    }
    return (nextSession() || list[list.length - 1]).id;
  }
  function goalsField(part) {
    if (part === 'vision') return { k: 'goals', label: 'Goals / vision', type: 'rows', min: 3, cols: [
      { k: 'goal', label: 'Goal', type: 'text' }, { k: 'pillar', label: 'Pillar', type: 'select', options: [''].concat(PILLARS.map(p => p[1])) },
      { k: 'by', label: 'By when', type: 'date' }, { k: 'achieved', label: 'Achieved (moves to p7)', type: 'date' }] };
    return { k: 'goals', label: 'Accomplishment / gratitude', type: 'rows', min: 1, cols: [
      { k: 'goal', label: 'Goal', type: 'text' }, { k: 'achieved', label: 'Achieved', type: 'date' }, { k: 'gratitude', label: 'Gratitude', type: 'area' }] };
  }
  function sheetOpen(spec) {
    return `<article class="wb-screen"><div class="wb-top"><span>Empire Circle · Student Handbook</span><span id="savedflag" class="saved"></span><span>${esc(spec.num)}</span></div><h1>${esc(spec.title)}</h1>${spec.sub ? `<div class="hb-sub">${esc(spec.sub)}</div>` : ''}`;
  }
  function pagerHTML(id, sid) {
    const i = BOOK.findIndex(p => p.id === id);
    const link = (p, cls) => p ? `<a class="${cls}" href="#wb/${p.id}${p.store === 'form' && sid ? '/' + sid : ''}"><div class="num">${esc(p.num)}</div><div>${esc(p.title)}</div></a>` : '<span></span>';
    return `<div class="pager">${link(BOOK[i - 1], 'left')}${link(BOOK[i + 1], 'right')}</div>`;
  }
  function sessionSwitch(pageId, currentId) {
    if (!S.sessions.length) return `<p class="muted">No session booked yet.</p><button type="button" class="btn" data-act="newsession" data-back="${pageId}">+ book a session</button>`;
    const opts = sessionsSorted().map(s => `<option value="${s.id}" ${s.id === currentId ? 'selected' : ''}>session ${s.number} · ${esc(fmtD(s.starts_at))}</option>`).join('');
    return `<label class="f" for="sesswitch">Session</label><div class="sessline"><select id="sesswitch" data-page="${pageId}">${opts}</select><button type="button" class="btn ghost sm" data-act="newsession" data-back="${pageId}">+ session</button></div>`;
  }
  function nameDateMeta(s, data, withToday) {
    const mid = withToday
      ? `<div class="box"><label class="f" for="todays_date">Today's date</label><input id="todays_date" type="date" data-k="todays_date" value="${esc((data && data.todays_date) || '')}"></div>`
      : `<div class="box"><div class="k">Coach</div><div class="v">${esc(s.coach)}</div></div>`;
    return `<div class="meta3"><div class="box"><div class="k">Name</div><div class="v">${esc(CFG.ownerName)}</div></div>${mid}<div class="box"><div class="k">Session date</div><div class="v">${esc(fmt(s.starts_at, TZ.coach))} AEDT<div class="muted">${esc(fmt(s.starts_at, TZ.here))} ${esc(TZL[TZ.here] || '')}</div></div></div></div>`;
  }
  function libraryHTML(d) {
    const row = f => `<div class="librow"><div class="t">${esc(f.label)}</div><label class="f" for="d_${f.k}">Completed</label><div class="row"><input id="d_${f.k}" type="date" data-k="${esc(f.k)}" value="${esc(d[f.k] || '')}"><button type="button" class="btn ghost sm" data-act="libtoday" data-k="${esc(f.k)}">today</button></div></div>`;
    const on = PAGES.library.fields.filter(f => !f.live), live = PAGES.library.fields.filter(f => f.live);
    return `<h2>On demand</h2>${on.map(row).join('')}<h2>Live events</h2>${live.map(row).join('')}`;
  }
  function historyHTML(list) {
    const snaps = S.pillar_snapshots.slice().sort((a, b) => a.taken_at.localeCompare(b.taken_at));
    const last = snaps[snaps.length - 1];
    const days = last ? Math.floor((now() - new Date(last.taken_at)) / 864e5) : null;
    const note = days == null ? 'Nothing filed yet. Re-rate every 90 days.' : (days >= 90 ? 'Last filed ' + days + ' days ago. Time to re-rate (every 90 days).' : 'Last filed ' + days + ' day' + (days === 1 ? '' : 's') + ' ago. Re-rate every 90 days.');
    const table = snaps.length ? `<table class="mini"><tr><th>Pillar</th>${snaps.map(s => `<th>${esc(fmtD(s.taken_at))}</th>`).join('')}</tr>${list.map(([k, n]) => `<tr><td>${esc(n)}</td>${snaps.map(s => `<td>${s.ratings && s.ratings[k] || '—'}</td>`).join('')}</tr>`).join('')}</table>` : '';
    return `<h2>Rating history</h2><p class="muted">${esc(note)} What you type saves on its own. Save today's ratings files a copy for the 90-day history.</p>${table}<div class="row" style="margin-top:8px"><button type="button" class="btn ghost" data-act="snapshot">save today's ratings</button></div>`;
  }
  function pillarsHTML(d, half) {
    const list = half === 'second' ? PILLARS.slice(4) : PILLARS.slice(0, 4);
    const cards = list.map(([k, n]) => `<div class="card pillar"><b>${esc(n.toUpperCase())}</b>
      <label class="f">If my pillar of ${esc(n)} was 10/10 it would look like</label><textarea data-k="${k}_sentence">${esc(d[k + '_sentence'] || '')}</textarea>
      <label class="f">Rating (trajectory, not realisation)</label><div class="rating">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<button type="button" class="${d[k + '_rating'] === i ? 'on' : ''}" data-rate="${k}:${i}">${i}</button>`).join('')}</div>
      <h2>One thing I can introduce to improve</h2>
      <label class="f">Daily</label><textarea class="short" data-k="${k}_daily">${esc(d[k + '_daily'] || '')}</textarea>
      <label class="f">Weekly</label><textarea class="short" data-k="${k}_weekly">${esc(d[k + '_weekly'] || '')}</textarea>
      <label class="f">Monthly</label><textarea class="short" data-k="${k}_monthly">${esc(d[k + '_monthly'] || '')}</textarea></div>`).join('');
    return `<p class="muted">One sentence for 10/10. Rate on trajectory, not realisation. Then one thing to introduce: daily, weekly, monthly.</p>` + cards + historyHTML(list);
  }
  V.book = () => {
    const ns = nextSession();
    const rtc = ns && formFor(ns.id, 'return_to_coach');
    const due = ns && rtc && rtc.status !== 'sent_by_james' ? `<div class="card banner-due"><div class="muted">NEXT · SESSION ${ns.number} · ${esc(fmtD(ns.starts_at))}</div><div class="big">p48 · Return to coach</div><div class="muted">${rtc.due_at ? 'due ' + esc(both(rtc.due_at)) : '24 hours prior'}. Fill it in, make the PDF, you send it.</div><div class="row" style="margin-top:10px"><a class="btn" href="#wb/p48/${ns.id}">open p48</a></div></div>` : '';
    const jumps = BOOK.map(p => `<a class="wb-jump" href="#wb/${p.id}"><span class="wb-num">${esc(p.num)}</span><span class="sp"><span class="t">${esc(p.title)}</span>${pageHas(p) ? '<i class="started"></i>' : ''}<div class="muted">${esc(p.sub || '')}</div></span></a>`).join('');
    return `<h1>workbook</h1><p class="muted pad" style="padding-top:0">The handbook, in order. Open a page and fill it in. It saves as you type.</p>${due}<div class="card" style="padding-top:4px;padding-bottom:4px">${jumps}</div>
      <h2>Also</h2><div class="card" style="padding-top:4px;padding-bottom:4px"><a class="wb-jump" href="#roles"><span class="wb-num">roles</span><span class="sp"><span class="t">ROLE SHEETS</span><div class="muted">Role description, critical factors, critical numbers, lag KPIs, last week</div></span></a>
      <a class="wb-jump" href="#commitments"><span class="wb-num">list</span><span class="sp"><span class="t">COMMITMENTS</span><div class="muted">What you said you'd do</div></span></a></div>
      <div class="row"><a class="btn ghost" href="#week">this week</a><a class="btn ghost" href="#progress">progress</a><a class="btn ghost" href="#settings">settings</a><a class="btn ghost" href="#sessions">sessions</a></div>`;
  };
  V.wb = (id, sid) => {
    const spec = BOOK.find(p => p.id === id);
    if (!spec) return '<p>That page is not in the book yet.</p>';
    let body = '';
    if (spec.store === 'page') {
      const r = pageRow(spec.key);
      if (!r) return '<p>loading…</p>';
      if (spec.special === 'library') {
        CUR = { table: 'pages', row: r, obj: r.data, def: PAGES.library };
        body = libraryHTML(r.data) + `<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="pdfpage" data-key="library">make PDF</button></div>`;
      } else if (spec.special === 'vision' || spec.special === 'gratitude') {
        const f = goalsField(spec.special);
        CUR = { table: 'pages', row: r, obj: r.data, def: { fields: [f] } };
        body = (spec.special === 'gratitude' ? '<p class="muted">When a goal on p6 gets an achieved date, record the gratitude here.</p>' : '<p class="muted">12-month goals. An achieved date moves the goal onto p7.</p>') + fieldHTML(f, r.data, 'f_') + `<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="pdfwb" data-id="${spec.id}">make PDF</button></div>`;
      } else if (spec.special === 'pillars') {
        CUR = { table: 'pages', row: r, obj: r.data, def: PAGES.pillars };
        body = pillarsHTML(r.data, spec.half) + `<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="pdfpage" data-key="pillars">make PDF (p16 and p17)</button></div>`;
      } else {
        const def = { title: spec.title, page: spec.num, sub: spec.sub, fields: spec.fields };
        CUR = { table: 'pages', row: r, obj: r.data, def };
        body = formBody(def) + `<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="pdfwb" data-id="${spec.id}">make PDF</button></div>`;
      }
    } else if (spec.store === 'entries') {
      CUR = null;
      const list = S.entries.filter(e => e.kind === spec.kind).sort((a, b) => (b.data.date || '').localeCompare(a.data.date || ''));
      body = `<p class="muted">Same sheet each time. Add one per event or mentoring session.</p><div class="row"><button type="button" class="btn" data-act="newentry" data-kind="${spec.kind}">+ new</button></div><div class="card list">${list.map(e => `<a class="li" href="#entry/${e.id}"><div><b>${esc(e.data.event || e.data.mentor || e.data.date || 'untitled')}</b><div class="muted">${esc(e.data.date || '')}</div></div><span>›</span></a>`).join('') || '<p class="muted">none yet.</p>'}</div>`;
    } else if (spec.store === 'form') {
      const s = S.sessions.find(x => x.id === sid);
      const row = s && formFor(s.id, spec.kind);
      body = sessionSwitch(spec.id, s && s.id);
      if (s && row) {
        const def = FORMS[spec.kind];
        const shown = def.fields ? Object.assign({}, def, { fields: def.fields.filter(f => f.k !== 'todays_date') }) : def;
        CUR = { table: 'forms', row: row, obj: row.data, def: shown };
        body += nameDateMeta(s, row.data, spec.kind === 'return_to_coach');
        if (row.due_at) body += `<p class="muted">due ${esc(both(row.due_at))}</p>`;
        body += (shown.fields ? formBody(shown) : '') + (shown.groups ? formBody(shown) : '');
        if (spec.kind === 'session_focus_plan') body += `<div class="row" style="margin-top:12px"><button type="button" class="btn ghost" data-act="actions2commit" data-sid="${s.id}">turn these actions into commitments</button></div>`;
        const pack = spec.kind === 'return_to_coach' ? `<button type="button" class="btn ghost" data-act="pack" data-sid="${s.id}" data-pack="pre">pre-session pack</button>` : (spec.kind === 'reflection' ? `<button type="button" class="btn ghost" data-act="pack" data-sid="${s.id}" data-pack="post">post-session pack</button>` : '');
        body += `<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="pdf" data-fid="${row.id}">make PDF</button>${pack}<select data-act-status data-fid="${row.id}" style="width:auto">${[['draft', 'draft'], ['ready', 'ready'], ['sent_by_james', 'i sent it']].map(([v, l]) => `<option value="${v}" ${v === row.status ? 'selected' : ''}>${l}</option>`).join('')}</select></div><p class="muted">Nothing is sent for you. Download the PDF, or use the share sheet, then you send it to MarieCris.</p>`;
      }
    }
    return sheetOpen(spec) + body + '</article>' + pagerHTML(spec.id, sid);
  };
  V.page = key => {
    const r = pageRow(key), def = PAGES[key]; if (!def) return '<p>not found</p>'; if (!r) return '<p>loading…</p>';
    CUR = { table: 'pages', row: r, obj: r.data, def };
    const body = def.special === 'pillars' ? pillarsHTML(r.data, 'first') + pillarsHTML(r.data, 'second') : (def.fields ? `<div class="card">${formBody(def)}</div>` : formBody(def));
    return `<h1>${esc(def.title)}</h1><div class="muted pad" style="padding-top:0">${def.page} · ${esc(def.sub || '')}</div>${body}
      <div class="card row"><button class="btn" data-act="pdfpage" data-key="${key}">make PDF</button><span id="savedflag" class="saved"></span></div>`;
  };
  V.entries = kind => {
    const def = ENTRIES[kind]; CUR = null;
    const list = S.entries.filter(e => e.kind === kind).sort((a, b) => (b.data.date || '').localeCompare(a.data.date || ''));
    return `<h1>${esc(def.title.toLowerCase())}</h1><div class="muted pad" style="padding-top:0">${def.page} · ${esc(def.sub)}</div><div class="row"><button class="btn" data-act="newentry" data-kind="${kind}">+ new</button></div>
      <div class="card list">${list.map(e => `<a class="li" href="#entry/${e.id}"><div><b>${esc(e.data.event || e.data.mentor || 'untitled')}</b><div class="muted">${esc(e.data.date || '')}</div></div><span>›</span></a>`).join('') || '<p class="muted">none yet.</p>'}</div>`;
  };
  V.entry = id => {
    const r = S.entries.find(e => e.id === id); if (!r) return '<p>not found</p>'; const def = ENTRIES[r.kind];
    CUR = { table: 'entries', row: r, obj: r.data, def };
    const back = r.kind === 'mentoring' ? '#wb/p30' : '#wb/p22';
    const spec = BOOK.find(p => p.kind === r.kind) || { num: def.page, title: def.title, sub: def.sub };
    return sheetOpen(spec) + formBody(def) + `<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="pdfentry" data-id="${id}">make PDF</button><a class="btn ghost" href="${back}">all ${esc(def.page)}</a></div><p class="muted">The app never sends.</p></article>`;
  };
  V.roles = () => {
    CUR = null;
    const list = S.role_sheets.slice().sort((a, b) => a.person.localeCompare(b.person));
    const complete = list.filter(r => r.description && (r.critical_factors || []).some(x => x.factor) && (r.critical_numbers || []).some(x => x.number) && (r.lag_kpis || []).some(x => x.kpi)).length;
    return `<h1>role sheets</h1><div class="muted pad" style="padding-top:0">role description · critical factors · critical numbers · lag KPIs · what have you achieved in the last week?</div>
      <div class="card"><div class="row"><span class="sp">complete</span><b>${complete}/${list.length}</b></div><div class="bar"><i style="width:${pct(complete, list.length)}%"></i></div></div>
      <div class="row"><button class="btn" data-act="newrole">+ team member</button><button class="btn ghost" data-act="rolescsv">CSV for MarieCris</button><button class="btn ghost" data-act="rolespdf">PDF (all)</button></div>
      <div class="card list">${list.map(r => `<a class="li" href="#role/${r.id}"><div><b>${esc(r.person)}</b><div class="muted">${esc(r.role || 'role tbc')}</div></div><span>›</span></a>`).join('') || '<p class="muted">add each team member. Jayde can pre-fill from the JDs.</p>'}</div>`;
  };
  V.role = id => {
    const r = S.role_sheets.find(x => x.id === id); if (!r) return '<p>not found</p>';
    CUR = { table: 'role_sheets', row: r, obj: r, def: ROLE };
    return `<h1>${esc(r.person)}</h1><div class="card">${formBody(ROLE)}</div><div class="card row"><a class="btn" href="#roles">done</a><span id="savedflag" class="saved"></span><span class="sp"></span><button class="btn ghost sm" data-act="delrole" data-id="${id}">delete</button></div>`;
  };
  V.progress = () => {
    CUR = null;
    const rows = sessionsSorted().map(s => { const cs = S.commitments.filter(c => c.session_id === s.id); const rtc = formFor(s.id, 'return_to_coach'); const onTime = rtc && rtc.status === 'sent_by_james' && rtc.data._sent_at && rtc.due_at && rtc.data._sent_at <= rtc.due_at;
      return `<tr><td>${s.number}</td><td>${esc(fmtD(s.starts_at))}</td><td>${cs.filter(isDone).length}/${cs.length}</td><td>${cs.filter(c => c.status === 'dropped').length}</td><td>${rtc ? (onTime ? '✓ on time' : rtc.status === 'sent_by_james' ? 'sent' : '—') : ''}</td></tr>`; }).join('');
    const snaps = S.pillar_snapshots.slice().sort((a, b) => a.taken_at.localeCompare(b.taken_at));
    const lib = (pageRow('library') || { data: {} }).data; const libN = PAGES.library.fields.filter(f => lib[f.k]).length;
    return `<h1>progress</h1><h2>sessions</h2><div class="card"><table class="mini"><tr><th>#</th><th>date</th><th>done</th><th>dropped</th><th>p48 form</th></tr>${rows}</table></div>
      <h2>pillars over time</h2><div class="card">${snaps.length ? `<table class="mini"><tr><th>pillar</th>${snaps.map(s => `<th>${esc(fmtD(s.taken_at))}</th>`).join('')}</tr>${PILLARS.map(([k, n]) => `<tr><td>${esc(n)}</td>${snaps.map(s => `<td>${s.ratings[k] || '—'}</td>`).join('')}</tr>`).join('')}</table>` : '<p class="muted">rate your pillars, then tap "save today\'s ratings".</p>'}</div>
      <h2>library</h2><div class="card"><div class="row"><span class="sp">videos completed</span><b>${libN}/${PAGES.library.fields.length}</b></div><div class="bar"><i style="width:${pct(libN, PAGES.library.fields.length)}%"></i></div></div>`;
  };
  V.settings = () => `<h1>settings</h1><div class="card"><label class="f">Where I am (time zone)</label><select id="tzsel">${Object.keys(TZL).map(z => `<option ${z === TZ.here ? 'selected' : ''}>${z}</option>`).join('')}</select>
    <p class="muted">coach times always show in Melbourne (AEDT) too.</p>
    <p class="muted">storage: ${store.name === 'local' ? 'this device only (local mode)' : 'Supabase, signed in as ' + esc(CFG.ownerEmail)}</p>
    ${store.name === 'local' ? '<button class="btn ghost" data-act="exportjson">export backup (json)</button>' : '<button class="btn ghost" data-act="signout">sign out</button>'}</div>`;
  V.week = () => '<p class="muted pad"><a href="#book">← workbook</a></p>' + V.today();

  // ---------- actions ----------
  const ACTIONS = {
    async toggle(d) { const c = S.commitments.find(x => x.id === d.id); c.status = isDone(c) ? 'scheduled' : 'done'; c.done_at = isDone(c) ? now().toISOString() : null; await store.patch('commitments', c, { status: c.status, done_at: c.done_at }); route(); },
    async newcommit() { const ns = nextSession(); const prior = ns ? sessionsSorted().filter(s => s.number < ns.number).pop() : null; const c = { id: uuid(), session_id: (prior || ns || {}).id || null, title: 'new commitment', who: 'James', status: 'todo', sort: S.commitments.length, source: '', notes: '' }; await store.put('commitments', c); location.hash = '#commit/' + c.id; },
    async delcommit(d) { if (!confirm('delete this commitment?')) return; await store.del('commitments', d.id); location.hash = '#commitments'; },
    async newsession(d) { const last = sessionsSorted().pop(); const start = last ? new Date(new Date(last.starts_at).getTime() + 14 * 864e5) : now(); const s = { id: uuid(), number: (last ? last.number : 0) + 1, starts_at: start.toISOString(), minutes: 30, status: 'booked', coach: 'MarieCris Beygel', notes: '', links: {} }; await store.put('sessions', s); await ensureForm(s.id, 'return_to_coach'); location.hash = d && d.back ? '#wb/' + d.back + '/' + s.id : '#session/' + s.id; },
    async newentry(d) { const e = { id: uuid(), kind: d.kind, data: { date: dayKey(now().toISOString()) } }; await store.put('entries', e); location.hash = '#entry/' + e.id; },
    async newrole() { const n = prompt('team member name?'); if (!n) return; const r = { id: uuid(), person: n, role: '', reports_to: '', description: '', critical_factors: [], critical_numbers: [], lag_kpis: [], last_week: '' }; await store.put('role_sheets', r); location.hash = '#role/' + r.id; },
    async delrole(d) { if (!confirm('delete this role sheet?')) return; await store.del('role_sheets', d.id); location.hash = '#roles'; },
    async snapshot() { const d = (pageRow('pillars') || {}).data || {}; const ratings = {}; PILLARS.forEach(([k]) => { if (d[k + '_rating']) ratings[k] = d[k + '_rating']; }); await store.put('pillar_snapshots', { id: uuid(), taken_at: now().toISOString(), ratings }); toast('ratings filed in history'); route(); },
    libtoday(d) { if (!CUR || !d.k) return; const v = dayKey(now().toISOString()); CUR.obj[d.k] = v; const input = document.querySelector('[data-k="' + d.k + '"]'); if (input) input.value = v; noteEdit(); saveSoon(CUR.table, CUR.row, fieldPatch(CUR, d.k)); },
    pdfwb(d, el) { const spec = BOOK.find(p => p.id === d.id); const r = pageRow(spec.key); const fields = spec.fields || [goalsField(spec.special)]; makePDF([genericPage({ title: spec.title, page: spec.num, sub: spec.sub, fields: fields }, r.data)], fileName(spec.title + ' ' + spec.num), el, 'wb'); },
    async actions2commit(d) { const r = formFor(d.sid, 'session_focus_plan'); let n = 0; const data = {}; for (const g of [1, 2, 3]) { const key = 'g' + g + '_actions'; for (const a of (r.data[key] || [])) { if (!a.action || a._c) continue; a._c = 1; n++; data[key] = r.data[key]; await store.put('commitments', { id: uuid(), session_id: d.sid, title: a.action, who: 'James', status: 'todo', due_at: a.fortnight ? new Date(a.fortnight + 'T17:00:00').toISOString() : null, source: 'p46 goal ' + g + ': ' + (r.data['g' + g + '_goal'] || ''), notes: '', sort: S.commitments.length }); } } if (n) await store.patch('forms', r, { data }); toast(n + ' commitment' + (n === 1 ? '' : 's') + ' added'); },
    pdf(d, el) { const r = S.forms.find(f => f.id === d.fid); makePDF([formPage(r)], fileName(FORMS[r.kind].short, S.sessions.find(s => s.id === r.session_id)), el, 'form'); },
    pack(d, el) { const s = S.sessions.find(x => x.id === d.sid); (async () => {
      if (d.pack === 'pre') { const r = await ensureForm(s.id, 'return_to_coach'); makePDF([formPage(r), commitPage(s)], fileName('Pre-session pack', s), el, 'pack-pre'); }
      else { const a = await ensureForm(s.id, 'session_focus_plan'), b = await ensureForm(s.id, 'reflection'); makePDF([formPage(a), formPage(b)], fileName('Post-session pack', s), el, 'pack-post'); } })(); },
    pdfpage(d, el) { const r = pageRow(d.key); makePDF([pagePage(d.key, r.data)], fileName(PAGES[d.key].title), el, 'page'); },
    pdfentry(d, el) { const r = S.entries.find(e => e.id === d.id); makePDF([genericPage(ENTRIES[r.kind], r.data)], fileName(ENTRIES[r.kind].title + ' ' + (r.data.date || '')), el, 'entry'); },
    rolespdf(_d, el) { makePDF(S.role_sheets.map(r => genericPage(Object.assign({}, ROLE, { title: 'ROLE SHEET · ' + r.person }), r)), fileName('Role sheets'), el, 'roles'); },
    rolescsv(_d, el) { const cols = ['person', 'role', 'reports_to', 'description', 'critical_factors', 'critical_numbers', 'lag_kpis', 'week_of', 'last_week']; const flat = v => Array.isArray(v) ? v.filter(x => Object.values(x).some(Boolean)).map(x => Object.values(x).filter(Boolean).join(' | ')).join('; ') : (v || ''); const q = v => '"' + String(v).replace(/"/g, '""') + '"'; const csv = [cols.join(',')].concat(S.role_sheets.map(r => cols.map(c => q(flat(r[c]))).join(','))).join('\n'); showFile(new Blob([csv], { type: 'text/csv' }), 'James-Russell_Role-sheets.csv', el); },
    exportjson(_d, el) { showFile(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }), 'empire-playbook-backup.json', el); },
    async signout() { await sb.auth.signOut(); location.reload(); }
  };
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.matches('[data-act-status]')) { const r = S.forms.find(f => f.id === t.dataset.fid); r.status = t.value; const patch = { status: r.status }; if (t.value === 'sent_by_james') { r.data._sent_at = now().toISOString(); patch.data = { _sent_at: r.data._sent_at }; } noteEdit(); await store.patch('forms', r, patch); flash(); }
    if (t.id === 'tzsel') { localStorage.setItem('epb:tz', t.value); TZ.here = t.value; toast('time zone set'); }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    const ce = t.closest('#cedit'); if (ce && t.dataset.ck) { const c = S.commitments.find(x => x.id === ce.dataset.id); const k = t.dataset.ck; c[k] = t.type === 'datetime-local' ? fromInput(t.value) : (k === 'session_id' && !t.value ? null : t.value); const patch = { [k]: c[k] }; if (k === 'status') { c.done_at = t.value === 'done' ? now().toISOString() : null; patch.done_at = c.done_at; } saveSoon('commitments', c, patch); }
    const se = t.closest('#sedit'); if (se && t.dataset.sk) { const s = S.sessions.find(x => x.id === se.dataset.id); const k = t.dataset.sk; s[k] = t.type === 'datetime-local' ? fromInput(t.value) : t.value; saveSoon('sessions', s, { [k]: s[k] }); }
  });

  // ---------- PDF (handbook page look) ----------
  const fileName = (what, s) => ['James-Russell', what.replace(/[^A-Za-z0-9]+/g, '-'), s ? 'Session-' + String(s.number).padStart(2, '0') + '_' + dayKey(s.starts_at) : dayKey(now().toISOString())].join('_').replace(/-+_/g, '_') + '.pdf';
  const hbTop = page => `<div class="hb-top"><span>EMPIRE CIRCLE · STUDENT HANDBOOK</span><span>${esc(page)}</span></div>`;
  const hbFoot = () => `<div class="foot"><span>${esc(CFG.ownerName)}</span><span>prepared ${esc(fmt(now().toISOString(), TZ.here))} ${TZL[TZ.here] || ''}</span></div>`;
  const box = (k, v) => `<div class="box"><div class="k">${esc(k)}</div><div class="v">${esc(v || '')}</div></div>`;
  function rowsTable(f, v) { const rows = (Array.isArray(v) ? v : []).filter(r => r && f.cols.some(c => r[c.k])); while (rows.length < (f.min || 1)) rows.push({}); return `<div class="k" style="margin-top:8px">${esc(f.label)}</div><table><tr>${f.cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr>${rows.map(r => `<tr>${f.cols.map(c => `<td>${esc(r[c.k] || '')}&nbsp;</td>`).join('')}</tr>`).join('')}</table>`; }
  const fieldOut = (f, o) => f.type === 'head' ? '' : f.type === 'rows' ? rowsTable(f, o[f.k]) : f.check ? `<tr><td>${esc(f.label)}</td><td>${esc(o[f.k] || '__/__/__')}</td></tr>` : box(f.label, o[f.k]);
  function formPage(r) {
    const def = FORMS[r.kind], s = S.sessions.find(x => x.id === r.session_id), d = r.data;
    const meta = `<div class="meta"><div><div class="k">Name</div><div class="v">${esc(CFG.ownerName)}</div></div>
      ${r.kind === 'return_to_coach' ? `<div><div class="k">Today's date</div><div class="v">${esc(d.todays_date || dayKey(now().toISOString()))}</div></div>` : `<div><div class="k">Coach</div><div class="v">${esc(s.coach)}</div></div>`}
      <div><div class="k">Session date</div><div class="v">${esc(fmt(s.starts_at, TZ.coach))} AEDT<br><span style="font-size:11px;color:#666">${esc(fmtT(s.starts_at, TZ.here))} ${TZL[TZ.here] || ''}</span></div></div></div>`;
    let body;
    if (def.groups) body = def.groups.map(g => `<div class="goal"><div class="gh">${esc(g.group)}${d[g.fields[2].k] ? ' · PRIORITY ' + esc(d[g.fields[2].k]) : ''}</div>${box('Key goal', d[g.fields[0].k])}${box('Outcome', d[g.fields[1].k])}${rowsTable(g.fields[3], d[g.fields[3].k])}</div>`).join('');
    else body = def.fields.filter(f => f.k !== 'todays_date' && f.type !== 'head').map(f => fieldOut(f, d)).join('');
    return `<div class="hb">${hbTop(def.page)}<h1>${esc(def.title)}</h1><div class="hb-sub">session ${s.number} · ${esc(def.when)}</div>${meta}${body}${hbFoot()}</div>`;
  }
  function commitPage(s) {
    const prior = sessionsSorted().filter(x => x.number < s.number).pop();
    const cs = S.commitments.filter(c => c.session_id === (prior || s).id).sort((a, b) => a.sort - b.sort);
    return `<div class="hb">${hbTop('commitments')}<h1>COMMITMENTS SINCE LAST SESSION</h1><div class="hb-sub">${cs.filter(isDone).length}/${cs.length} done · from session ${(prior || s).number}</div>
      <table><tr><th>Commitment</th><th>Who</th><th>Slot</th><th>Due</th><th>Status</th></tr>${cs.map(c => `<tr><td>${esc(c.title)}</td><td>${esc(c.who)}</td><td>${esc(c.slot_start ? fmt(c.slot_start, TZ.here) : '')}</td><td>${esc(c.due_at ? fmtD(c.due_at) : '')}</td><td><b>${esc(c.status)}</b></td></tr>`).join('')}</table>${hbFoot()}</div>`;
  }
  function genericPage(def, o) {
    const body = def.fields ? (def.fields.some(f => f.check) ? `<table>${def.fields.map(f => fieldOut(f, o)).join('')}</table>` : def.fields.map(f => fieldOut(f, o)).join('')) : def.groups.map(g => `<div class="goal"><div class="gh">${esc(g.group)}</div>${g.fields.map(f => fieldOut(f, o)).join('')}</div>`).join('');
    return `<div class="hb">${hbTop(def.page)}<h1>${esc(def.title)}</h1>${def.sub ? `<div class="hb-sub">${esc(def.sub)}</div>` : ''}<div class="meta"><div><div class="k">Name</div><div class="v">${esc(CFG.ownerName)}</div></div></div>${body}${hbFoot()}</div>`;
  }
  function pagePage(key, d) {
    if (key !== 'pillars') return genericPage(PAGES[key], d);
    const half = (list, p) => `<div class="hb">${hbTop(p)}<h1>LIFE PILLAR</h1><div class="hb-sub">one thing I can introduce to improve</div>
      ${list.map(([k, n]) => `<div class="goal"><div class="gh">${esc(n.toUpperCase())} · ${d[k + '_rating'] ? d[k + '_rating'] + '/10' : '__/10'}</div>${box('If my pillar of ' + n + ' was 10/10 it would look like', d[k + '_sentence'])}
      <table><tr><th>Daily</th><th>Weekly</th><th>Monthly</th></tr><tr><td>${esc(d[k + '_daily'] || '')}&nbsp;</td><td>${esc(d[k + '_weekly'] || '')}&nbsp;</td><td>${esc(d[k + '_monthly'] || '')}&nbsp;</td></tr></table></div>`).join('')}${hbFoot()}</div>`;
    return half(PILLARS.slice(0, 4), 'p16') + half(PILLARS.slice(4), 'p17');
  }
  // one preview per user per page. memory for this visit, IndexedDB so a reload keeps it.
  // it is dropped only when an answer on that page changes, not when the form is redrawn.
  const pdfMem = new Map();
  let previewGen = 0, buildToken = 0, restoreToken = 0, building = false;
  const pdfUser = () => localStorage.getItem('epb:email') || 'local';
  const pageKey = () => (location.hash.slice(1) || 'book').split('?')[0];
  const storeId = key => pdfUser() + '|' + key;
  let pdfDbP;
  function openPdfDb() {
    if (pdfDbP) return pdfDbP;
    if (!window.indexedDB) { pdfDbP = Promise.resolve(null); return pdfDbP; }
    pdfDbP = new Promise((resolve, reject) => {
      const req = indexedDB.open('epb-pdf', 1);
      req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('previews')) db.createObjectStore('previews', { keyPath: 'id' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(e => { console.error(e); return null; });
    return pdfDbP;
  }
  function idbOp(mode, fn) {
    return openPdfDb().then(db => {
      if (!db) return null;
      return new Promise((resolve, reject) => {
        const tx = db.transaction('previews', mode);
        const out = fn(tx.objectStore('previews'));
        tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
        tx.onerror = () => reject(tx.error);
      });
    }).catch(e => { console.error(e); return null; });
  }
  const idbPut = rec => idbOp('readwrite', s => { s.put(rec); });
  const idbDel = id => idbOp('readwrite', s => { s.delete(id); });
  const idbGet = id => openPdfDb().then(db => {
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('previews', 'readonly');
      const req = tx.objectStore('previews').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }).catch(e => { console.error(e); return null; });
  function dropStored(key) { const id = storeId(key); pdfMem.delete(id); idbDel(id); }
  function noteEdit() {
    restoreToken++;
    previewGen++;
    dropStored(pageKey());
    const slot = document.getElementById('pdfprev');
    if (slot) slot.remove();
  }
  async function pdfHash(pages) {
    const s = pages.map(p => p.replace(/<div class="foot">[\s\S]*?<\/div>/g, '')).join('\u0000');
    if (crypto.subtle && window.TextEncoder) {
      const dig = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(dig)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i);
    return (h >>> 0).toString(16) + ':' + s.length;
  }
  function jobFor(kind) {
    const [r, a, b] = (location.hash.slice(1) || '').split('?')[0].split('/');
    if (r === 'wb') {
      const spec = BOOK.find(p => p.id === a);
      if (!spec) return null;
      if (kind === 'wb' && spec.store === 'page' && spec.special !== 'library' && spec.special !== 'pillars') {
        const row = pageRow(spec.key); if (!row) return null;
        const fields = spec.fields || [goalsField(spec.special)];
        return { pages: [genericPage({ title: spec.title, page: spec.num, sub: spec.sub, fields: fields }, row.data)] };
      }
      if (kind === 'page' && (spec.special === 'library' || spec.special === 'pillars')) {
        const row = pageRow(spec.key); if (!row) return null;
        return { pages: [pagePage(spec.key, row.data)] };
      }
      if (spec.store === 'form') {
        const s = S.sessions.find(x => x.id === b); if (!s) return null;
        if (kind === 'form') { const row = formFor(s.id, spec.kind); if (!row) return null; return { pages: [formPage(row)] }; }
        if (kind === 'pack-pre') { const row = formFor(s.id, 'return_to_coach'); if (!row) return null; return { pages: [formPage(row), commitPage(s)] }; }
        if (kind === 'pack-post') { const fa = formFor(s.id, 'session_focus_plan'), fb = formFor(s.id, 'reflection'); if (!fa || !fb) return null; return { pages: [formPage(fa), formPage(fb)] }; }
      }
    }
    if (r === 'entry' && kind === 'entry') { const row = S.entries.find(e => e.id === a); if (!row) return null; return { pages: [genericPage(ENTRIES[row.kind], row.data)] }; }
    if (r === 'roles' && kind === 'roles') return { pages: S.role_sheets.map(row => genericPage(Object.assign({}, ROLE, { title: 'ROLE SHEET · ' + row.person }), row)) };
    return null;
  }
  function previewAnchor(kind) {
    if (kind === 'pack-pre' || kind === 'pack-post') return document.querySelector('[data-act="pack"]');
    return document.querySelector('[data-act="pdfwb"], [data-act="pdfpage"], [data-act="pdf"], [data-act="pdfentry"], [data-act="rolespdf"]');
  }
  function iosDevice() {
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }
  function asFile(blob, name) {
    let type = blob.type;
    if (!type || type === 'application/octet-stream') {
      if (/\.pdf$/i.test(name)) type = 'application/pdf';
      else if (/\.csv$/i.test(name)) type = 'text/csv';
      else type = 'application/json';
    }
    return new File([blob], name, { type });
  }
  function canShareFile(file) {
    try { return !!(navigator.canShare && navigator.canShare({ files: [file] })); }
    catch (e) { return false; }
  }
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function shareFile(blob, name) {
    const file = asFile(blob, name);
    if (canShareFile(file)) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    downloadBlob(blob, name);
  }
  async function downloadFile(blob, name) {
    const file = asFile(blob, name);
    // Safari, including the installed PWA, ignores <a download> for a blob PDF.
    if (iosDevice() && canShareFile(file)) {
      try { await navigator.share({ files: [file], title: name }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    downloadBlob(blob, name);
  }
  function imagesFromCanvas(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return [];
    const sliceH = Math.max(1, Math.floor(canvas.width * (1123 / 794)));
    const maxW = 900;
    const scale = Math.min(1, maxW / canvas.width);
    const imgs = [];
    for (let i = 0, sy = 0; sy < canvas.height; i++, sy += sliceH) {
      const sh = Math.min(sliceH, canvas.height - sy);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(canvas.width * scale));
      c.height = Math.max(1, Math.round(sh * scale));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, c.width, c.height);
      const img = new Image();
      img.src = c.toDataURL('image/jpeg', 0.86);
      img.alt = 'PDF page ' + (i + 1);
      imgs.push(img);
    }
    return imgs;
  }
  function showPreview(blob, name, anchor, images, scroll) {
    const slot = document.createElement('div');
    slot.id = 'pdfprev'; slot.className = 'pdfprev';
    slot.dataset.name = name; slot.dataset.bytes = String(blob.size);
    const row = document.createElement('div'); row.className = 'row';
    const dl = document.createElement('button');
    dl.type = 'button'; dl.className = 'btn'; dl.id = 'pdfdl'; dl.textContent = 'download';
    dl.onclick = e => { e.preventDefault(); e.stopPropagation(); downloadFile(blob, name); };
    const sh = document.createElement('button');
    sh.type = 'button'; sh.className = 'btn ghost'; sh.id = 'pdfsh'; sh.textContent = 'share…';
    sh.onclick = e => { e.preventDefault(); e.stopPropagation(); shareFile(blob, name); };
    row.append(dl, sh);
    const note = document.createElement('p'); note.className = 'muted';
    note.textContent = name + '. Nothing is sent. You choose where it goes.';
    slot.append(row, note);
    if (images) {
      const frame = document.createElement('div'); frame.className = 'pdfprev-frame';
      if (images.length) images.forEach(img => frame.appendChild(img));
      else { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Preview could not be drawn. Download or share the file.'; frame.appendChild(p); }
      slot.appendChild(frame);
    }
    const old = document.getElementById('pdfprev'); if (old) old.remove();
    const host = anchor && anchor.closest && anchor.closest('.row');
    if (host && host.parentNode) host.parentNode.insertBefore(slot, host.nextSibling);
    else $('#app').appendChild(slot);
    if (scroll !== false) slot.scrollIntoView({ block: 'nearest' });
  }
  function showFile(blob, name, anchor) { showPreview(blob, name, anchor, null, true); }
  function rememberPdf(key, kind, hash, blob, name, images) {
    const rec = { id: storeId(key), key, kind, hash, blob, name, images: images.map(img => img.src) };
    pdfMem.set(rec.id, rec);
    idbPut(rec);
    return rec;
  }
  async function restorePreview() {
    const token = ++restoreToken;
    const key = pageKey();
    const id = storeId(key);
    let rec = pdfMem.get(id);
    if (!rec) rec = await idbGet(id);
    if (token !== restoreToken || !rec) return;
    const job = jobFor(rec.kind);
    if (!job) return;
    const hash = await pdfHash(job.pages);
    if (token !== restoreToken) return;
    if (hash !== rec.hash) { dropStored(key); return; }
    pdfMem.set(id, rec);
    const images = (rec.images || []).map((src, i) => { const img = new Image(); img.src = src; img.alt = 'PDF page ' + (i + 1); return img; });
    showPreview(rec.blob, rec.name, previewAnchor(rec.kind), images.length ? images : null, false);
  }
  async function makePDF(pages, name, anchor, kind) {
    const gen = ++previewGen;
    const mine = ++buildToken;
    const key = pageKey();
    building = true;
    const root = document.createElement('div'); root.innerHTML = pages.join('');
    const busy = toast('making PDF…');
    try {
      // page images, not a blob iframe: iOS Safari (and the home-screen app) will not paint a PDF blob.
      // x/y must be 0. html2pdf centers the page in the live viewport, so on a tablet or desktop
      // the measured left is (viewport - 794) / 2. The clone is drawn in a 794px window, where that
      // same page sits at 0. Keeping the live offset shifts the page off the canvas and clips it.
      const worker = html2pdf().set({ margin: 0, filename: name, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true, x: 0, y: 0, scrollX: 0, scrollY: 0, windowWidth: 794, windowHeight: 11230 }, jsPDF: { unit: 'px', format: [794, 1123], hotfixes: ['px_scaling'] }, pagebreak: { mode: ['css'], after: '.hb' } }).from(root);
      const blob = await worker.outputPdf('blob');
      if (gen !== previewGen) return;
      let images = [];
      try { images = imagesFromCanvas(await worker.get('canvas')); }
      catch (e) { console.error(e); }
      if (gen !== previewGen) return;
      const hash = await pdfHash(pages);
      if (gen !== previewGen) return;
      window.EPB_LAST_PDF = { name, size: blob.size };
      rememberPdf(key, kind || 'wb', hash, blob, name, images);
      if (pageKey() !== key) return;
      showPreview(blob, name, anchor, images, true);
    } catch (e) {
      console.error(e);
      if (gen === previewGen) toast('could not make the PDF');
    } finally {
      if (busy) busy.remove();
      if (mine === buildToken) building = false;
    }
  }

  // ---------- router ----------
  async function route() {
    let raw = location.hash.slice(1);
    if (!raw || raw.indexOf('access_token=') !== -1 || raw.indexOf('error=') !== -1 || raw.indexOf('error_description=') !== -1) {
      history.replaceState(null, '', location.pathname + location.search + '#book');
      raw = 'book';
    }
    let [r, a, b] = raw.split('/');
    if (r === 'today') { history.replaceState(null, '', location.pathname + location.search + '#book'); r = 'book'; a = undefined; b = undefined; }
    const pageAlias = { library: 'p4', life_board: 'p6', life_dna: 'p11', pillars: 'p16', bank_zone: 'p18', branding: 'p20' };
    if (r === 'page' && pageAlias[a]) { location.hash = '#wb/' + pageAlias[a]; return; }
    const formAlias = { session_focus_plan: 'p46', reflection: 'p47', return_to_coach: 'p48' };
    if (r === 'form' && formAlias[b]) { location.hash = '#wb/' + formAlias[b] + (a ? '/' + a : ''); return; }
    if (r === 'entries') { location.hash = '#wb/' + (a === 'mentoring' ? 'p30' : 'p22'); return; }
    if (r === 'wb') {
      const spec = BOOK.find(p => p.id === a);
      if (!spec) { location.hash = '#book'; return; }
      try {
        if (spec.store === 'page') await ensurePage(spec.key);
        if (spec.store === 'form') {
          const sid = (b && S.sessions.some(s => s.id === b)) ? b : defaultSid(spec.kind);
          if (sid) { await ensureForm(sid, spec.kind); if (b !== sid) history.replaceState(null, '', location.pathname + location.search + '#wb/' + spec.id + '/' + sid); b = sid; }
        }
      } catch (e) {
        // the toast already says save failed. still render the page.
        console.error(e);
      }
    }
    document.querySelectorAll('#nav a').forEach(x => x.classList.toggle('on', x.dataset.r === ({ commit: 'commitments', session: 'sessions', form: 'book', page: 'book', entries: 'book', entry: 'book', role: 'roles', wb: 'book', week: 'commitments' }[r] || r)));
    const render = () => { CUR = null; $('#app').innerHTML = (V[r] || V.book)(a, b); };
    render(); lockForViewer(); bindEditor(() => { render(); lockForViewer(); }); window.scrollTo(0, 0);
    restorePreview();
  }
  window.addEventListener('hashchange', route);

  // ---------- boot ----------
  // auth notes (2 Dec): PKCE, not implicit. Implicit sessions have no refresh token, so the next
  // visit after the access token expires is a full sign-in again. The 6-digit code still works in
  // any browser. A magic link only finishes in the browser that asked for it.
  // The session is written to localStorage, a cookie, and IndexedDB. iPhone Chrome/Safari often
  // drop localStorage when the app is closed; the other two copies put it back.
  function cookieBase(key) {
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 33 + key.charCodeAt(i)) >>> 0;
    return 'epba' + h.toString(36);
  }
  function cookieSecure() { return location.protocol === 'https:' ? '; Secure' : ''; }
  function writeAuthCookie(key, value) {
    const base = cookieBase(key), secure = cookieSecure();
    const enc = encodeURIComponent(value), size = 3000, n = Math.max(1, Math.ceil(enc.length / size));
    for (let i = 0; i < n; i++) document.cookie = base + '.' + i + '=' + enc.slice(i * size, (i + 1) * size) + '; Max-Age=31536000; Path=/; SameSite=Lax' + secure;
    document.cookie = base + '.n=' + n + '; Max-Age=31536000; Path=/; SameSite=Lax' + secure;
    for (let i = n; i < n + 6; i++) document.cookie = base + '.' + i + '=; Max-Age=0; Path=/' + secure;
  }
  function readAuthCookie(key) {
    const raw = typeof document.cookie === 'string' ? document.cookie : '';
    if (!raw) return null;
    const base = cookieBase(key), map = {};
    raw.split('; ').forEach(p => { const i = p.indexOf('='); if (i > 0) map[p.slice(0, i)] = p.slice(i + 1); });
    const n = parseInt(map[base + '.n'] || '0', 10);
    if (!n) return null;
    let enc = '';
    for (let i = 0; i < n; i++) { if (map[base + '.' + i] == null) return null; enc += map[base + '.' + i]; }
    try { return decodeURIComponent(enc); } catch (e) { return null; }
  }
  function clearAuthCookie(key) {
    const base = cookieBase(key), secure = cookieSecure();
    document.cookie = base + '.n=; Max-Age=0; Path=/' + secure;
    for (let i = 0; i < 8; i++) document.cookie = base + '.' + i + '=; Max-Age=0; Path=/' + secure;
  }
  function authIdb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('no idb')); return; }
      const req = indexedDB.open('epb-auth', 1);
      req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function idbAuthGet(key) {
    if (!window.indexedDB) return Promise.resolve(null);
    return authIdb().then(db => new Promise((resolve, reject) => {
      const req = db.transaction('kv', 'readonly').objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result == null ? null : String(req.result));
      req.onerror = () => reject(req.error);
    })).catch(() => null);
  }
  function idbAuthSet(key, value) {
    if (!window.indexedDB) return Promise.resolve();
    return authIdb().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(String(value), key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    })).catch(() => {});
  }
  function idbAuthDel(key) {
    if (!window.indexedDB) return Promise.resolve();
    return authIdb().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    })).catch(() => {});
  }
  const authStorage = {
    async getItem(key) {
      let local = null;
      try { local = localStorage.getItem(key); } catch (e) {}
      if (local) return local;
      let cookie = null;
      try { cookie = readAuthCookie(key); } catch (e) {}
      if (cookie) { try { localStorage.setItem(key, cookie); } catch (e) {} return cookie; }
      const idb = await idbAuthGet(key);
      if (idb) { try { localStorage.setItem(key, idb); } catch (e) {} try { writeAuthCookie(key, idb); } catch (e) {} return idb; }
      return null;
    },
    async setItem(key, value) {
      try { localStorage.setItem(key, value); } catch (e) {}
      try { writeAuthCookie(key, value); } catch (e) {}
      await idbAuthSet(key, value);
    },
    async removeItem(key) {
      try { localStorage.removeItem(key); } catch (e) {}
      try { clearAuthCookie(key); } catch (e) {}
      await idbAuthDel(key);
    }
  };
  const urlAuth = () => {
    const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search);
    return { tokens: h.has('access_token'), refresh: h.get('refresh_token') || '', access: h.get('access_token') || '', code: q.has('code'), error: h.get('error_description') || q.get('error_description') || h.get('error') || q.get('error') };
  };
  const cleanUrl = () => history.replaceState(null, '', location.pathname + '#book');
  const authRedirect = () => location.origin + location.pathname;
  async function boot() {
    if (CFG.supabaseUrl && CFG.supabaseKey) {
      const ua = urlAuth();
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: authStorage } });
      let { data: { session }, error } = await sb.auth.getSession();
      if (!session && ua.tokens && ua.access && ua.refresh) {
        const restored = await sb.auth.setSession({ access_token: ua.access, refresh_token: ua.refresh });
        session = restored.data && restored.data.session;
        error = restored.error || error;
      }
      if (ua.tokens || ua.code || ua.error) cleanUrl();
      if (!session) {
        let msg = '';
        if (ua.error) msg = 'that sign-in didn\'t work (' + ua.error.replace(/\+/g, ' ') + '). use Google, or the code from the email.';
        else if (ua.code) msg = 'that link can only finish in the browser that asked for it. use the code from the email, or continue with Google.';
        else if (error) msg = error.message;
        return loginView(msg);
      }
      return afterSignIn(session);
    }
    store = Local; $('#mode').textContent = 'local mode · this device only';
    await store.load(); await seedIfEmpty(); route();
  }
  async function afterSignIn(session) {
    const em = (session.user.email || '').toLowerCase();
    const isOwner = em === CFG.ownerEmail.toLowerCase();
    VIEWER = !isOwner && (CFG.viewerEmails || []).map(x => x.toLowerCase()).includes(em);
    if (isOwner && session.user.id && String(session.user.id).indexOf('601c8e91') !== 0) {
      await sb.auth.signOut();
      return loginView('that Google sign-in did not match the existing playbook. use the email code.');
    }
    if (!isOwner && !VIEWER) { await sb.auth.signOut(); return loginView('that account is not allowed.'); }
    localStorage.setItem('epb:email', em);
    store = VIEWER ? ReadOnly : Remote; $('#mode').textContent = VIEWER ? 'read-only' : 'synced'; $('#nav').style.display = '';
    if (VIEWER) { viewerBanner(); document.body.classList.add('ro'); }
    await store.load(); await seedIfEmpty(); route();
  }
  let cooldownUntil = 0;
  function loginView(msg) {
    $('#nav').style.display = 'none';
    const allowed = [CFG.ownerEmail].concat(CFG.viewerEmails || []);
    const last = localStorage.getItem('epb:email');
    const pre = allowed.includes(last) ? last : CFG.ownerEmail;
    $('#app').innerHTML = `<h1>sign in</h1><div class="card">
      <button class="btn" id="google" type="button" style="width:100%">continue with Google</button>
      <p class="muted" id="gst"></p>
      <p class="muted" style="text-align:center;margin:14px 0 4px">or use an email code</p>
      <label class="f" for="em">your email</label>
      <select id="em">${allowed.map(x => `<option ${x === pre ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      <p>we'll email you a 6-digit code (and a link).</p>
      ${msg ? `<p class="muted" id="lmsg">${esc(msg)}</p>` : ''}
      <button class="btn ghost" id="go" type="button">email me a code</button><p class="muted" id="st"></p>
      <label class="f" for="otp">code from the email</label>
      <input id="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="10" placeholder="123456">
      <div class="row" style="margin-top:10px"><button class="btn" id="vf" type="button">sign in</button></div>
      <p class="muted">the code works in any browser. the link only finishes in this browser. once you're in, you stay in.</p></div>`;
    const go = $('#go'), st = $('#st'), gst = $('#gst');
    $('#google').onclick = async () => {
      const btn = $('#google');
      btn.disabled = true; gst.textContent = 'opening Google…';
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: authRedirect(), queryParams: { login_hint: $('#em').value, prompt: 'select_account' } } });
      if (error) { btn.disabled = false; gst.textContent = error.message; }
    };
    const tick = () => { const s = Math.ceil((cooldownUntil - Date.now()) / 1000); if (s > 0) { go.disabled = true; go.textContent = 'sent. new code in ' + s + 's'; setTimeout(tick, 1000); } else { go.disabled = false; go.textContent = 'email me a code'; } };
    tick();
    go.onclick = async () => {
      if (go.disabled) return; go.disabled = true; st.textContent = 'sending…';
      const { error } = await sb.auth.signInWithOtp({ email: $('#em').value, options: { emailRedirectTo: authRedirect(), shouldCreateUser: true } });
      const wait = error && /after (\d+) seconds/.exec(error.message || '');
      cooldownUntil = Date.now() + (wait ? +wait[1] : 60) * 1000;
      st.textContent = error ? (wait ? 'a code was sent recently. check your inbox, or wait ' + wait[1] + 's.' : error.message) : 'sent. check your inbox for the code.';
      tick(); $('#otp').focus();
    };
    const verify = async () => {
      const token = ($('#otp').value || '').replace(/\D/g, '');
      if (token.length < 6) { st.textContent = 'enter the code from the email.'; return; }
      $('#vf').disabled = true; st.textContent = 'checking…';
      const { data, error } = await sb.auth.verifyOtp({ email: $('#em').value, token, type: 'email' });
      $('#vf').disabled = false;
      if (error || !data.session) { st.textContent = error ? error.message : 'that code didn\'t work. get a new one.'; return; }
      cleanUrl(); afterSignIn(data.session);
    };
    $('#vf').onclick = verify;
    $('#otp').addEventListener('keydown', e => { if (e.key === 'Enter') verify(); });
  }
  boot().catch(e => { console.error(e); $('#app').innerHTML = '<div class="card">something broke: ' + esc(e.message) + '</div>'; });
  window.EPB = { S, ACTIONS };
})();
