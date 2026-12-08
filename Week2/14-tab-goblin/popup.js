const $ = id => document.getElementById(id);
let IDLE_MIN = 30; // tabs unused for this many minutes get eaten (set in the popup)
const ago = ms => { const m = Math.floor((Date.now() - ms) / 60000); if (m < 1) return 'now'; if (m < 60) return m + ' min'; const h = Math.floor(m / 60); if (h < 24) return h + ' h'; return Math.floor(h / 24) + ' d'; };
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const msg = t => { $('msg').textContent = t; setTimeout(() => $('msg').textContent = '', 2500); };

function drawGoblin(n, asleep) {
  // mood: happy (few tabs) → hungry → full & sleepy
  const color = n > 30 ? '#dc2626' : n > 15 ? '#d97706' : '#16a34a';
  const mouth = asleep > 10 ? 'M35 68 Q50 60 65 68' : n > 30 ? 'M32 66 Q50 82 68 66 Z' : 'M35 64 Q50 76 65 64';
  const eyes = asleep > 10 ? '<path d="M30 45h12M58 45h12" stroke="#111" stroke-width="4"/>' : '<circle cx="36" cy="45" r="7" fill="#fff"/><circle cx="64" cy="45" r="7" fill="#fff"/><circle cx="38" cy="46" r="3.5"/><circle cx="66" cy="46" r="3.5"/>';
  $('goblin').innerHTML = `<path d="M18 30 L8 12 L30 24 M82 30 L92 12 L70 24" fill="${color}"/><ellipse cx="50" cy="55" rx="38" ry="35" fill="${color}"/>${eyes}<path d="${mouth}" fill="${n > 30 ? '#7f1d1d' : 'none'}" stroke="#111" stroke-width="3"/>`;
  $('mood').textContent = n > 30 ? `${asleep} asleep · goblin is STARVING, feed me!` : n > 15 ? `${asleep} asleep · goblin is getting hungry` : asleep > 10 ? `${asleep} asleep · goblin is full and sleepy` : `${asleep} asleep · goblin is happy`;
}

async function getKeep() { return (await chrome.storage.local.get('keep')).keep || []; }

async function render() {
  const tabs = await chrome.tabs.query({});
  const keep = await getKeep();
  const asleep = tabs.filter(t => t.discarded).length;
  $('count').textContent = tabs.length + ' tabs open';
  drawGoblin(tabs.length, asleep);
  tabs.sort((a, b) => (a.lastAccessed || 0) - (b.lastAccessed || 0));
  $('list').innerHTML = tabs.map(t => `<div class="tab ${t.discarded ? 'asleep' : ''}" data-id="${t.id}">
    <img src="${esc(t.favIconUrl || 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22/>')}" alt="">
    <span class="t">${t.discarded ? '💤 ' : ''}${esc(t.title)}</span><span class="age">${t.lastAccessed ? ago(t.lastAccessed) : ''}</span>
    <button class="keep ${keep.includes(t.url) ? 'on' : ''}" data-keep="${esc(t.url)}">${keep.includes(t.url) ? 'Keep' : '+Keep'}</button></div>`).join('');
  const { sessions = [] } = await chrome.storage.local.get('sessions');
  $('sessions').innerHTML = sessions.length ? sessions.map((s, i) => `<div class="sess"><span>${new Date(s.at).toLocaleString()} · ${s.tabs.length} tabs</span>
    <span><button data-restore="${i}">Restore</button> <button data-del="${i}">✕</button></span></div>`).join('') : '<div class="sess" style="color:#94a3a0">None yet</div>';
}

// Does this tab have a half-filled form? Then the goblin must not eat it.
async function hasUnsavedForm(tabId) {
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: () =>
      [...document.querySelectorAll('input, textarea, select')].some(el =>
        el.type === 'checkbox' || el.type === 'radio' ? el.checked !== el.defaultChecked
        : el.tagName === 'SELECT' ? [...el.options].some(o => o.selected !== o.defaultSelected)
        : el.type !== 'hidden' && el.type !== 'password' && el.value !== el.defaultValue) || document.querySelector('[contenteditable="true"]')?.textContent.trim().length > 0 });
    return r.result;
  } catch (e) { return false; } // pages Chrome won't let us inspect (chrome://) are skipped elsewhere
}

$('feed').onclick = async () => {
  const tabs = await chrome.tabs.query({});
  const keep = await getKeep();
  let eaten = 0, saved = 0;
  for (const t of tabs) {
    if (t.active || t.discarded || t.pinned || t.audible || keep.includes(t.url)) continue;
    if (!t.url || !/^https?:/.test(t.url)) continue;
    if (t.lastAccessed && Date.now() - t.lastAccessed < IDLE_MIN * 60000) continue;
    if (await hasUnsavedForm(t.id)) { saved++; continue; }
    try { await chrome.tabs.discard(t.id); eaten++; } catch (e) { }
  }
  msg(`Nom nom! ${eaten} tabs put to sleep.${saved ? ` Skipped ${saved} with half-filled forms.` : ''}`);
  render();
};

$('save').onclick = async () => {
  const tabs = await chrome.tabs.query({});
  const { sessions = [] } = await chrome.storage.local.get('sessions');
  sessions.unshift({ at: Date.now(), tabs: tabs.filter(t => /^https?:/.test(t.url || '')).map(t => ({ url: t.url, title: t.title, pinned: t.pinned })) });
  await chrome.storage.local.set({ sessions: sessions.slice(0, 10) });
  msg('Session saved'); render();
};

$('list').onclick = async e => {
  const k = e.target.dataset.keep;
  if (k !== undefined) {
    let keep = await getKeep();
    keep = keep.includes(k) ? keep.filter(u => u !== k) : [...keep, k];
    await chrome.storage.local.set({ keep }); render(); return;
  }
  const row = e.target.closest('[data-id]');
  if (row) { const t = await chrome.tabs.update(+row.dataset.id, { active: true }); chrome.windows.update(t.windowId, { focused: true }); }
};

$('sessions').onclick = async e => {
  const { sessions = [] } = await chrome.storage.local.get('sessions');
  if (e.target.dataset.restore !== undefined) {
    const s = sessions[e.target.dataset.restore];
    const open = new Set((await chrome.tabs.query({})).map(t => t.url));
    const todo = s.tabs.filter(t => !open.has(t.url));
    const w = await chrome.windows.create({ url: todo.length ? todo[0].url : undefined });
    for (const t of todo.slice(1)) await chrome.tabs.create({ windowId: w.id, url: t.url, pinned: t.pinned, active: false });
    msg(`Restored ${todo.length} tabs (${s.tabs.length - todo.length} were already open)`);
  } else if (e.target.dataset.del !== undefined) {
    sessions.splice(e.target.dataset.del, 1); await chrome.storage.local.set({ sessions }); render();
  }
};

chrome.storage.local.get('idleMin').then(({ idleMin }) => { if (idleMin !== undefined) IDLE_MIN = idleMin; $('idle').value = String(IDLE_MIN); });
$('idle').onchange = e => { IDLE_MIN = +e.target.value; chrome.storage.local.set({ idleMin: IDLE_MIN }); };
render();
