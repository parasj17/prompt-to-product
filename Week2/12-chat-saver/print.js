// Small Markdown → HTML renderer for the saved chat (headings, lists, tables, code, quotes, links, bold/italic).
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = s => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
  .replace(/~~([^~]+)~~/g, '<del>$1</del>')
  .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '[image: $1]')
  .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');

function render(md) {
  const L = md.split('\n'), out = [];
  for (let i = 0; i < L.length; i++) {
    let l = L[i];
    if (/^```/.test(l)) { const buf = []; i++; while (i < L.length && !/^```\s*$/.test(L[i])) buf.push(L[i++]); out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    if (/^## (🧑|🤖)/.test(l)) { out.push(`<h2 class="role ${l.includes('🧑') ? 'user' : ''}">${esc(l.slice(3))}</h2>`); continue; }
    const h = l.match(/^(#{1,6}) (.*)/); if (h) { out.push(`<h${Math.min(6, h[1].length + 1)}>${inline(h[2])}</h${Math.min(6, h[1].length + 1)}>`); continue; }
    if (/^\|/.test(l)) { const rows = []; while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]); i--;
      const cells = r => r.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => inline(c.trim().replace(/\\\|/g, '|')));
      out.push('<table>' + rows.filter((_, k) => k !== 1).map((r, k) => '<tr>' + cells(r).map(c => k ? `<td>${c}</td>` : `<th>${c}</th>`).join('') + '</tr>').join('') + '</table>'); continue; }
    if (/^\s*([-*]|\d+\.) /.test(l)) { const items = []; const ordered = /^\s*\d+\./.test(l);
      while (i < L.length && (/^\s*([-*]|\d+\.) /.test(L[i]) || (/^\s{2,}\S/.test(L[i]) && items.length))) { const m = L[i].match(/^(\s*)(?:[-*]|\d+\.) (.*)/); if (m) items.push({ d: Math.floor(m[1].length / 3), t: m[2] }); else items[items.length - 1].t += ' ' + L[i].trim(); i++; } i--;
      out.push(`<${ordered ? 'ol' : 'ul'}>` + items.map(it => `<li style="margin-left:${it.d * 20}px">${inline(it.t)}</li>`).join('') + `</${ordered ? 'ol' : 'ul'}>`); continue; }
    if (/^> /.test(l)) { const q = []; while (i < L.length && /^> ?/.test(L[i])) q.push(L[i++].replace(/^> ?/, '')); i--; out.push(`<blockquote>${q.map(inline).join('<br>')}</blockquote>`); continue; }
    if (/^---\s*$/.test(l)) continue;
    if (l.trim()) { const p = [l]; while (i + 1 < L.length && L[i + 1].trim() && !/^(#|```|\||>|\s*([-*]|\d+\.) )/.test(L[i + 1])) p.push(L[++i]); out.push(`<p>${p.map(inline).join('<br>')}</p>`); }
  }
  return out.join('\n');
}
(async () => {
  const { printJob } = await chrome.storage.local.get('printJob');
  if (!printJob) { document.getElementById('doc').textContent = 'Nothing to print.'; return; }
  document.title = printJob.title;
  const body = printJob.md.replace(/^# .*\n\n> .*\n> .*\n\n/, '');
  document.getElementById('doc').innerHTML = `<h1>${esc(printJob.title)}</h1><div class="src">Saved from ${esc(printJob.site)} · ${new Date().toLocaleString()}<br>${esc(printJob.url)}</div>` + render(body);
  document.getElementById('p').onclick = () => print();
  setTimeout(() => print(), 400);
})();
