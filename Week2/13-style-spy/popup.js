// Runs inside the web page: measure every visible element's computed colours and fonts.
function scanPage() {
  const toHex = c => {
    const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
    if (!m || (m[4] !== undefined && +m[4] < 0.1)) return null;
    return '#' + [m[1], m[2], m[3]].map(v => Math.round(+v).toString(16).padStart(2, '0')).join('');
  };
  const colors = {}, fonts = {};
  const add = (hex, w) => { if (hex) colors[hex] = (colors[hex] || 0) + w; };
  const vw = innerWidth, vh = innerHeight;
  for (const el of document.querySelectorAll('body, body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > vh * 3 || r.right < 0 || r.left > vw) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) continue;
    const area = Math.min(r.width, vw) * Math.min(r.height, vh * 3);
    add(toHex(s.backgroundColor), area);
    // text colour weighted by amount of text directly inside the element
    let text = 0;
    for (const n of el.childNodes) if (n.nodeType === 3) text += n.textContent.trim().length;
    if (text) {
      const size = parseFloat(s.fontSize);
      add(toHex(s.color), text * size * size * 0.6);
      const fam = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const key = `${fam}|${s.fontWeight}|${Math.round(size)}`;
      fonts[key] = (fonts[key] || 0) + text;
    }
    if (parseFloat(s.borderTopWidth) > 0) add(toHex(s.borderTopColor), r.width * parseFloat(s.borderTopWidth));
  }
  const total = Object.values(colors).reduce((a, b) => a + b, 0) || 1;
  return {
    title: document.title, host: location.host,
    colors: Object.entries(colors).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([hex, v]) => ({ hex, pct: v / total * 100 })),
    fonts: Object.entries(fonts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => { const [family, weight, size] = k.split('|'); return { family, weight, size: +size, chars: n }; })
  };
}

const $ = id => document.getElementById(id);
let data = null;
const toast = t => { $('toast').textContent = t; $('toast').style.display = 'block'; setTimeout(() => $('toast').style.display = 'none', 1200); };
const copy = t => navigator.clipboard.writeText(t).then(() => toast('Copied: ' + (t.length > 30 ? 'CSS' : t)));

function toCss(kit) {
  const names = ['bg', 'surface', 'text', 'primary', 'accent', 'muted'];
  const lines = kit.colors.slice(0, 6).map((c, i) => `  --color-${names[i] || 'extra-' + i}: ${c.hex};`);
  const sorted = [...kit.fonts].sort((a, b) => b.size - a.size);
  const heading = sorted[0], body = [...kit.fonts].sort((a, b) => b.chars - a.chars)[0];
  if (heading) lines.push(`  --font-heading: "${heading.family}", sans-serif;`, `  --font-heading-weight: ${heading.weight};`, `  --font-heading-size: ${heading.size}px;`);
  if (body) lines.push(`  --font-body: "${body.family}", sans-serif;`, `  --font-body-weight: ${body.weight};`, `  --font-body-size: ${body.size}px;`);
  return `/* ${kit.name} – from ${kit.host} */\n:root {\n${lines.join('\n')}\n}\nbody { background: var(--color-bg); color: var(--color-text); font: var(--font-body-weight) var(--font-body-size)/1.5 var(--font-body); }\nh1, h2, h3 { font-family: var(--font-heading); font-weight: var(--font-heading-weight); }\na, button { color: var(--color-primary); }`;
}

function render() {
  $('site').textContent = data.host + ' · ' + data.title;
  $('colors').innerHTML = data.colors.map(c => `<div><button data-c="${c.hex}" style="background:${c.hex}" title="${c.pct.toFixed(1)}%"></button><small>${c.hex}<br>${c.pct.toFixed(0)}%</small></div>`).join('');
  $('fonts').innerHTML = data.fonts.map(f => `<div class="font" data-f="font-family: '${f.family}'; font-weight: ${f.weight}; font-size: ${f.size}px;"><span style="font-family:'${f.family}';font-weight:${f.weight}">${f.family}</span><span>${f.weight} · ${f.size}px</span></div>`).join('') || '<i>No text found</i>';
  $('kitName').value = data.host.replace(/^www\./, '');
}
$('colors').onclick = e => { const c = e.target.dataset.c; if (c) copy(c); };
$('fonts').onclick = e => { const f = e.target.closest('[data-f]'); if (f) copy(f.dataset.f); };
$('copyCss').onclick = () => { if (!data) return; const css = toCss({ ...data, name: $('kitName').value }); $('css').hidden = false; $('css').textContent = css; copy(css); };

async function loadKits() {
  const { kits = [] } = await chrome.storage.local.get('kits');
  $('kits').innerHTML = kits.length ? kits.map((k, i) => `<div class="kit"><span><b>${k.name}</b> <span class="dots">${k.colors.slice(0, 6).map(c => `<span style="background:${c.hex}"></span>`).join('')}</span></span>
    <span><button class="b" data-css="${i}">CSS</button> <button class="b" data-del="${i}">✕</button></span></div>`).join('') : '<i>No kits saved yet</i>';
  $('kits').onclick = async e => {
    const i = e.target.dataset.css ?? e.target.dataset.del; if (i === undefined) return;
    if (e.target.dataset.css !== undefined) { const css = toCss(kits[i]); $('css').hidden = false; $('css').textContent = css; copy(css); }
    else { kits.splice(i, 1); await chrome.storage.local.set({ kits }); loadKits(); }
  };
}
$('saveKit').onclick = async () => {
  if (!data) return;
  const { kits = [] } = await chrome.storage.local.get('kits');
  kits.unshift({ name: $('kitName').value || data.host, host: data.host, colors: data.colors, fonts: data.fonts, saved: Date.now() });
  await chrome.storage.local.set({ kits }); toast('Kit saved'); loadKits();
};

(async () => {
  loadKits();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scanPage });
    data = res.result; render();
  } catch (e) {
    $('site').textContent = 'Chrome blocks extensions on this page (e.g. chrome:// or the Web Store). Try a normal website.';
  }
})();
