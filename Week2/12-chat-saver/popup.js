const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let chat = null, picked = new Set();

const fileName = ext => ($('fname').value.trim() || 'chat').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-').slice(0, 80) + '.' + ext;
const chosen = () => chat.msgs.filter((_, i) => picked.has(i));
function toMarkdown() {
  const head = `# ${chat.title}\n\n> Saved from ${chat.site} · ${new Date().toLocaleString()}  \n> ${chat.url}\n\n`;
  return head + chosen().map(m => `## ${m.role === 'user' ? '🧑 You' : '🤖 ' + chat.site}\n\n${m.md}`).join('\n\n---\n\n') + '\n';
}

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let res;
  try { [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] }); }
  catch (e) { $('site').textContent = ''; $('body').innerHTML = '<p class="err">Chrome blocks reading this page.</p>'; return; }
  chat = res.result;
  if (!chat || chat.error || !chat.msgs.length) { $('site').textContent = ''; $('body').innerHTML = `<p class="err">${esc(chat?.error || 'No messages found. Scroll to load the whole chat, then try again.')}</p>`; return; }
  picked = new Set(chat.msgs.map((_, i) => i));
  $('site').textContent = chat.site + ' · ' + chat.title;
  const codes = chat.msgs.reduce((a, m) => a + (m.md.match(/^```/gm) || []).length / 2, 0), tables = chat.msgs.reduce((a, m) => a + (m.md.match(/^\| ---/gm) || []).length, 0);
  $('body').innerHTML = `<div class="stats"><div>Messages<b>${chat.msgs.length}</b></div><div>Code blocks<b>${Math.floor(codes)}</b></div><div>Tables<b>${tables}</b></div></div>
    <div class="sel"><span id="cnt"></span><a id="all">All</a><a id="none">None</a><a id="ai">Only AI answers</a></div>
    <div class="list" id="list"></div>
    <div class="btns"><label>File name<input type="text" id="fname" value="${esc(chat.title)}"></label>
    <button class="p" id="pdf">Save as PDF</button><button id="md">Save as Markdown</button></div>`;
  const draw = () => {
    $('list').innerHTML = chat.msgs.map((m, i) => `<label class="m"><input type="checkbox" data-i="${i}" ${picked.has(i) ? 'checked' : ''}><b>${m.role === 'user' ? '🧑' : '🤖'}</b><span>${esc(m.md.slice(0, 90))}</span></label>`).join('');
    $('cnt').textContent = `${picked.size} of ${chat.msgs.length} selected`;
  };
  draw();
  $('list').onchange = e => { const i = +e.target.dataset.i; e.target.checked ? picked.add(i) : picked.delete(i); $('cnt').textContent = `${picked.size} of ${chat.msgs.length} selected`; };
  $('all').onclick = () => { picked = new Set(chat.msgs.map((_, i) => i)); draw(); };
  $('none').onclick = () => { picked.clear(); draw(); };
  $('ai').onclick = () => { picked = new Set(chat.msgs.map((m, i) => m.role === 'assistant' ? i : -1).filter(i => i >= 0)); draw(); };
  $('md').onclick = () => {
    if (!picked.size) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toMarkdown()], { type: 'text/markdown' })); a.download = fileName('md'); a.click();
  };
  $('pdf').onclick = async () => {
    if (!picked.size) return;
    await chrome.storage.local.set({ printJob: { title: $('fname').value.trim() || chat.title, site: chat.site, url: chat.url, md: toMarkdown() } });
    chrome.tabs.create({ url: chrome.runtime.getURL('print.html') });
  };
})();
