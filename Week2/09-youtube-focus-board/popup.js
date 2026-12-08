const $ = id => document.getElementById(id);
const DEF = { hideShorts: true, hideRecs: true, hideComments: true, gate: true };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

async function render() {
  const d = await chrome.storage.local.get(['settings', 'list', 'notes', 'unlockUntil', 'time', 'reasons']);
  const s = { ...DEF, ...(d.settings || {}) }, time = d.time || {}, list = d.list || [], notes = d.notes || {};
  document.querySelectorAll('[data-k]').forEach(c => { c.checked = s[c.dataset.k]; c.onchange = async () => { s[c.dataset.k] = c.checked; await chrome.storage.local.set({ settings: s }); }; });
  $('today').textContent = Math.round((time[new Date().toLocaleDateString('en-CA')] || 0) / 60) + ' min';
  const left = (d.unlockUntil || 0) - Date.now();
  $('lock').textContent = !s.gate ? 'open' : left > 0 ? `open ${Math.ceil(left / 60000)} min` : 'locked';
  $('list').innerHTML = list.length ? list.map((v, i) => `<div class="item"><input type="checkbox" data-i="${i}" ${v.done ? 'checked' : ''}>
      <a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank">${esc(v.title)}<br>${(notes[v.id] || []).sort((a, b) => a.t - b.t).map(n => `<span class="n" data-v="${esc(v.id)}" data-t="${n.t}">${fmt(n.t)} · ${esc(n.text)}</span>`).join('<br>')}</a>
      <button data-del="${i}">✕</button></div>`).join('') : '<i>Open a lecture and click "+ Add to study list" under the video.</i>';
  $('list').onclick = async e => {
    if (e.target.dataset.t) { e.preventDefault(); chrome.tabs.create({ url: `https://www.youtube.com/watch?v=${e.target.dataset.v}&t=${e.target.dataset.t}s` }); return; }
    if (e.target.dataset.del !== undefined) { list.splice(e.target.dataset.del, 1); await chrome.storage.local.set({ list }); render(); }
    if (e.target.dataset.i !== undefined) { list[e.target.dataset.i].done = e.target.checked; await chrome.storage.local.set({ list }); }
  };
  const days = [...Array(7)].map((_, i) => { const x = new Date(); x.setDate(x.getDate() - 6 + i); return x.toLocaleDateString('en-CA'); });
  const mins = days.map(k => Math.round((time[k] || 0) / 60)), max = Math.max(10, ...mins);
  $('week').innerHTML = mins.map((m, i) => `<div title="${days[i]}: ${m} min" style="flex:1;background:#dc2626;border-radius:4px 4px 0 0;height:${Math.max(2, m / max * 100)}%"></div>`).join('');
  $('reasons').innerHTML = (d.reasons || []).slice(0, 5).map(r => `<div class="reason">${new Date(r.at).toLocaleString()} · ${esc(r.text)}</div>`).join('') || '<i>None yet</i>';
}
$('relock').onclick = async () => { await chrome.storage.local.set({ unlockUntil: 0 }); render(); };
render();
