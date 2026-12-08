const COLS = ['Saved', 'Applied', 'Interview', 'Result'];
const $ = id => document.getElementById(id);
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let jobs = [], editing = null;

async function load() { jobs = (await chrome.storage.local.get('jobs')).jobs || []; render(); }
const save = () => chrome.storage.local.set({ jobs });
function dl(d) {
  if (!d) return '';
  const days = Math.round((new Date(d + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000);
  const cls = days < 0 ? 'past' : days <= 3 ? 'soon' : '';
  const txt = days < 0 ? 'closed' : days === 0 ? 'today!' : days === 1 ? 'tomorrow' : `in ${days} days`;
  return `<div class="dl ${cls}">📅 ${new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · ${txt}</div>`;
}
function render() {
  const q = $('q').value.toLowerCase();
  const show = jobs.filter(j => !q || [j.role, j.company, j.notes, j.location].join(' ').toLowerCase().includes(q));
  $('board').innerHTML = COLS.map(c => {
    const list = show.filter(j => j.status === c).sort((a, b) => (a.deadline || '9') < (b.deadline || '9') ? -1 : 1);
    return `<div class="col" data-c="${c}"><h2>${c}<span>${list.length}</span></h2>${list.map(j => `<div class="card" draggable="true" data-id="${j.id}">
      <b>${esc(j.role)}</b><span class="co">${esc(j.company)}${j.location ? ' · ' + esc(j.location) : ''}</span>${dl(j.deadline)}
      ${j.notes ? `<div style="font-size:12px;color:#64748b;margin-top:4px">${esc(j.notes)}</div>` : ''}
      <div class="act">${j.link ? `<a href="${esc(j.link)}" target="_blank">Open ↗</a>` : ''}<button data-edit="${j.id}">Edit</button></div></div>`).join('') || '<div class="empty">Drag cards here</div>'}</div>`;
  }).join('');
  document.querySelectorAll('.card').forEach(el => el.ondragstart = e => e.dataTransfer.setData('id', el.dataset.id));
  document.querySelectorAll('.col').forEach(col => {
    col.ondragover = e => { e.preventDefault(); col.classList.add('over'); };
    col.ondragleave = () => col.classList.remove('over');
    col.ondrop = async e => { e.preventDefault(); const j = jobs.find(x => x.id === e.dataTransfer.getData('id')); if (j) { j.status = col.dataset.c; await save(); render(); } };
  });
}
$('board').onclick = e => { const id = e.target.dataset.edit; if (id) openEdit(jobs.find(j => j.id === id)); };
function openEdit(j) {
  editing = j; const f = $('form');
  for (const k of ['role', 'company', 'link', 'deadline', 'location', 'status', 'notes']) f[k].value = j ? j[k] || '' : k === 'status' ? 'Saved' : '';
  $('del').style.display = j ? '' : 'none'; $('modal').classList.add('on'); f.role.focus();
}
$('form').onsubmit = async e => {
  e.preventDefault(); const f = $('form'), d = {};
  for (const k of ['role', 'company', 'link', 'deadline', 'location', 'status', 'notes']) d[k] = f[k].value.trim();
  if (editing) { if (editing.deadline !== d.deadline) delete editing.reminded; Object.assign(editing, d); }
  else jobs.push({ id: Date.now().toString(36), added: new Date().toLocaleDateString('en-CA'), ...d });
  await save(); chrome.runtime.sendMessage('check'); $('modal').classList.remove('on'); render();
};
$('cancel').onclick = () => $('modal').classList.remove('on');
$('del').onclick = async () => { if (!confirm('Delete this job?')) return; jobs = jobs.filter(j => j !== editing); await save(); $('modal').classList.remove('on'); render(); };
$('add').onclick = () => openEdit(null);
$('q').oninput = render;
$('csv').onclick = () => {
  const cols = ['role', 'company', 'status', 'deadline', 'location', 'link', 'notes', 'added'];
  const cell = v => /[",\n]/.test(v = String(v || '')) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const csv = '﻿' + [cols.map(c => c[0].toUpperCase() + c.slice(1)).join(','), ...jobs.map(j => cols.map(c => cell(j[c])).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `job-board-${new Date().toLocaleDateString('en-CA')}.csv`; a.click();
};
chrome.storage.onChanged.addListener(load);
load();
