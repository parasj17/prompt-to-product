// YouTube Focus Board – content script
const DEF = { hideShorts: true, hideRecs: true, hideComments: true, gate: true };
const today = () => new Date().toLocaleDateString('en-CA');
const fmt = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const vidId = () => new URLSearchParams(location.search).get('v');
let settings = { ...DEF }, state = { list: [], notes: {}, unlockUntil: 0, time: {} };

async function load() {
  const d = await chrome.storage.local.get(['settings', 'list', 'notes', 'unlockUntil', 'time']);
  settings = { ...DEF, ...(d.settings || {}) };
  state = { list: d.list || [], notes: d.notes || {}, unlockUntil: d.unlockUntil || 0, time: d.time || {} };
}
function applySwitches() {
  const h = document.documentElement;
  h.classList.toggle('ytfb-shorts', settings.hideShorts);
  h.classList.toggle('ytfb-recs', settings.hideRecs);
  h.classList.toggle('ytfb-comments', settings.hideComments);
}
// Shorts pages → normal player (or block)
function redirectShorts() {
  if (settings.hideShorts && location.pathname.startsWith('/shorts/')) {
    location.replace('/watch?v=' + location.pathname.split('/')[2]);
  }
}

/* ---------- "Why are you here?" gate ---------- */
function gate() {
  const locked = settings.gate && Date.now() > state.unlockUntil;
  const g = document.getElementById('ytfb-gate');
  if (!locked) { g?.remove(); return; }
  if (g || !document.body) return;
  document.querySelectorAll('video').forEach(v => v.pause());
  const el = document.createElement('div');
  el.id = 'ytfb-gate';
  el.innerHTML = `<div class="box"><h2>🎯 Why are you here?</h2><p>Type what you came to do. YouTube unlocks for 60 minutes.</p>
    <textarea placeholder="e.g. Revising thermodynamics, lecture 2 on the Carnot cycle"></textarea>
    <button disabled>Unlock for 60 minutes</button><small>At least 15 characters. Your reasons are saved in the extension popup.</small></div>`;
  document.body.appendChild(el);
  const ta = el.querySelector('textarea'), btn = el.querySelector('button');
  ta.focus();
  ta.oninput = () => btn.disabled = ta.value.trim().length < 15;
  btn.onclick = async () => {
    const { reasons = [] } = await chrome.storage.local.get('reasons');
    reasons.unshift({ at: Date.now(), text: ta.value.trim() });
    state.unlockUntil = Date.now() + 60 * 60000;
    await chrome.storage.local.set({ unlockUntil: state.unlockUntil, reasons: reasons.slice(0, 50) });
    el.remove();
  };
}

/* ---------- study panel with timestamp notes ---------- */
function panel() {
  const id = vidId(), host = document.querySelector('#below') || document.querySelector('ytd-watch-metadata')?.parentElement;
  let p = document.getElementById('ytfb-panel');
  if (!id || !host) { p?.remove(); return; }
  if (!p) { p = document.createElement('div'); p.id = 'ytfb-panel'; host.prepend(p); }
  if (p.dataset.v === id && p.dataset.n === String((state.notes[id] || []).length) && p.dataset.l === String(state.list.length)) return;
  p.dataset.v = id; p.dataset.n = String((state.notes[id] || []).length); p.dataset.l = String(state.list.length);
  const inList = state.list.find(x => x.id === id), notes = (state.notes[id] || []).slice().sort((a, b) => a.t - b.t);
  const title = document.querySelector('ytd-watch-metadata h1')?.textContent.trim() || document.title.replace(/ - YouTube$/, '');
  p.innerHTML = `<h3>📚 Study board <span>${inList ? (inList.done ? '<button data-a="undone">✓ Done</button>' : '<button data-a="done">Mark done</button>') : '<button data-a="add">+ Add to study list</button>'}</span></h3>
    ${notes.map((n, i) => `<div class="note" data-t="${n.t}"><b>${fmt(n.t)}</b><span>${n.text.replace(/</g, '&lt;')}</span><button data-del="${i}" style="margin-left:auto">✕</button></div>`).join('') || '<div class="muted">No notes yet. Pause at a key moment and add one.</div>'}
    <div class="row"><input placeholder="Note at the current time… (Enter)"><button data-a="note">Add note</button></div>`;
  const add = async () => {
    const inp = p.querySelector('input'), v = document.querySelector('video'); if (!inp.value.trim() || !v) return;
    (state.notes[id] = state.notes[id] || []).push({ t: Math.floor(v.currentTime), text: inp.value.trim() });
    await chrome.storage.local.set({ notes: state.notes }); panel();
  };
  p.querySelector('input').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') add(); };
  p.onclick = async e => {
    const a = e.target.dataset.a, del = e.target.dataset.del;
    if (a === 'note') return add();
    if (a === 'add') { state.list.push({ id, title, done: false }); await chrome.storage.local.set({ list: state.list }); }
    if (a === 'done' || a === 'undone') { inList.done = a === 'done'; await chrome.storage.local.set({ list: state.list }); }
    if (del !== undefined) { const sorted = notes[del]; state.notes[id] = state.notes[id].filter(n => n !== state.notes[id].find(x => x.t === sorted.t && x.text === sorted.text)); await chrome.storage.local.set({ notes: state.notes }); }
    const row = e.target.closest('.note');
    if (row && del === undefined) { const v = document.querySelector('video'); if (v) { v.currentTime = +row.dataset.t; v.play(); } }
    p.dataset.v = ''; panel();
  };
}

/* ---------- time spent today ---------- */
setInterval(async () => {
  if (document.hidden || !document.hasFocus()) return;
  const d = today();
  const { time = {} } = await chrome.storage.local.get('time');
  time[d] = (time[d] || 0) + 5;
  await chrome.storage.local.set({ time });
}, 5000);

/* ---------- keep everything applied as YouTube changes pages without reloading ---------- */
function tick() { applySwitches(); redirectShorts(); gate(); panel(); }
(async () => {
  await load(); applySwitches(); redirectShorts();
  document.addEventListener('yt-navigate-finish', tick);
  new MutationObserver(() => { clearTimeout(window.__ytfbT); window.__ytfbT = setTimeout(tick, 300); }).observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => gate(), 15000); // re-lock when the 60 minutes are over
  tick();
})();
chrome.storage.onChanged.addListener(async () => { await load(); tick(); });
// Jump to a note's time when opened from the popup with &t=
