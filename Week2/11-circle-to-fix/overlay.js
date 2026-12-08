(() => {
  if (window.__circleToFix) { window.__circleToFix.reset(); return; }

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font-family:system-ui,Segoe UI,sans-serif}
    canvas{position:fixed;inset:0;width:100vw;height:100vh;cursor:crosshair}
    .bar{position:fixed;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:6px;background:#111827;padding:6px;border-radius:12px;box-shadow:0 8px 30px #0006}
    .bar button,.panel button{font:600 13px system-ui;padding:8px 12px;border-radius:8px;border:none;background:#374151;color:#fff;cursor:pointer}
    .bar button.on{background:#ef4444}
    .hint{position:fixed;top:64px;left:50%;transform:translateX(-50%);background:#111827cc;color:#fff;padding:5px 12px;border-radius:8px;font-size:12px}
    .panel{position:fixed;right:16px;bottom:16px;width:min(380px,92vw);background:#111827;color:#f9fafb;border-radius:14px;padding:14px;box-shadow:0 12px 40px #0008;font-size:13px}
    .panel img{width:100%;border-radius:8px;border:1px solid #374151;max-height:180px;object-fit:contain;background:#000}
    .panel code{display:block;background:#1f2937;padding:6px 8px;border-radius:6px;margin:8px 0;font:12px ui-monospace,Consolas,monospace;word-break:break-all;color:#93c5fd}
    .panel textarea{width:100%;min-height:70px;border-radius:8px;border:1px solid #4b5563;background:#0b1220;color:#fff;padding:8px;font:13px system-ui}
    .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.panel button.p{background:#ef4444}
    .ok{color:#4ade80;font-weight:700;margin-top:6px;min-height:18px}
  </style>
  <canvas></canvas>
  <div class="bar"><button data-s="circle" class="on">◯ Circle</button><button data-s="box">▭ Box</button><button data-s="arrow">➚ Arrow</button><button data-x>✕ Cancel (Esc)</button></div>
  <div class="hint">Draw around the problem</div>`;
  document.documentElement.appendChild(host);

  const $ = s => root.querySelector(s), cv = $('canvas'), ctx = cv.getContext('2d');
  let shape = 'circle', start = null, cur = null, result = null;
  const dpr = devicePixelRatio || 1;
  const size = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();

  function drawShape(c, a, b, s, k = 1) {
    c.save(); c.strokeStyle = '#ef4444'; c.fillStyle = '#ef4444'; c.lineWidth = 4 * k; c.lineCap = 'round';
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y);
    if (s === 'box') c.strokeRect(x, y, w, h);
    else if (s === 'circle') { c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2 + 4 * k, h / 2 + 4 * k, 0, 0, 7); c.stroke(); }
    else { const ang = Math.atan2(b.y - a.y, b.x - a.x), L = 16 * k; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - L * Math.cos(ang - .45), b.y - L * Math.sin(ang - .45)); c.lineTo(b.x - L * Math.cos(ang + .45), b.y - L * Math.sin(ang + .45)); c.fill(); }
    c.restore();
  }
  const redraw = () => { ctx.clearRect(0, 0, innerWidth, innerHeight); ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, 0, innerWidth, innerHeight); if (start && cur) drawShape(ctx, start, cur, shape); };
  redraw();

  root.querySelector('.bar').onclick = e => {
    if (e.target.dataset.x !== undefined) return close();
    if (e.target.dataset.s) { shape = e.target.dataset.s; root.querySelectorAll('.bar button').forEach(b => b.classList.toggle('on', b === e.target)); }
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey, true);
  cv.onpointerdown = e => { if (result) return; start = { x: e.clientX, y: e.clientY }; cur = start; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!start || result) return; cur = { x: e.clientX, y: e.clientY }; redraw(); };
  cv.onpointerup = async () => { if (!start || result) return; if (Math.hypot(cur.x - start.x, cur.y - start.y) < 8) { start = null; redraw(); return; } await finish(); };

  // Build a short, readable CSS selector for an element.
  function selector(el) {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && parts.length < 5; n = n.parentElement) {
      if (n.id && !/\d{4,}/.test(n.id)) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let s = n.tagName.toLowerCase();
      const cls = [...n.classList].filter(c => !/^(ng-|css-|sc-|_)|\d{3,}/.test(c)).slice(0, 2);
      if (cls.length) s += '.' + cls.map(c => CSS.escape(c)).join('.');
      const sib = n.parentElement ? [...n.parentElement.children].filter(x => x.tagName === n.tagName) : [];
      if (sib.length > 1) s += `:nth-of-type(${sib.indexOf(n) + 1})`;
      parts.unshift(s);
      if (n === document.body) break;
    }
    return parts.join(' > ');
  }
  // Pick the element under the drawing: start at its centre, climb while the parent still fits the drawing.
  function pickElement(box) {
    const cx = box.x + box.w / 2, cy = (shape === 'arrow' ? cur.y : box.y + box.h / 2), px = shape === 'arrow' ? cur.x : cx;
    let el = document.elementFromPoint(px, cy);
    if (!el) return null;
    const area = Math.max(1, box.w * box.h);
    while (shape !== 'arrow' && el.parentElement && el.parentElement !== document.body) {
      const r = el.getBoundingClientRect(), pr = el.parentElement.getBoundingClientRect();
      if (r.width * r.height >= area * 0.5 || pr.width * pr.height > area * 2.2) break;
      el = el.parentElement;
    }
    return el;
  }

  async function finish() {
    const box = { x: Math.min(start.x, cur.x), y: Math.min(start.y, cur.y), w: Math.abs(start.x - cur.x), h: Math.abs(start.y - cur.y) };
    host.style.display = 'none';                       // hide our drawing so we find the real page element
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const el = pickElement(box);
    const shot = await chrome.runtime.sendMessage('capture');
    host.style.display = '';
    if (!el) return close();
    // crop the screenshot around the drawing and draw the shape on it
    let png = null;
    if (shot && shot.dataUrl) {
      const img = new Image(); img.src = shot.dataUrl; await img.decode();
      const k = img.width / innerWidth, pad = 80;
      const x0 = Math.max(0, box.x - pad), y0 = Math.max(0, box.y - pad), x1 = Math.min(innerWidth, box.x + box.w + pad), y1 = Math.min(innerHeight, box.y + box.h + pad);
      const c = document.createElement('canvas'); c.width = (x1 - x0) * k; c.height = (y1 - y0) * k;
      const g = c.getContext('2d'); g.drawImage(img, x0 * k, y0 * k, c.width, c.height, 0, 0, c.width, c.height);
      g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); drawShape(g, start, cur, shape, 1);
      png = await new Promise(r => c.toBlob(r, 'image/png'));
    }
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const styles = ['display', 'position', 'width', 'height', 'padding', 'margin', 'font-size', 'line-height', 'color', 'background-color', 'border', 'overflow', 'white-space', 'flex', 'grid-template-columns', 'z-index']
      .map(p => [p, cs.getPropertyValue(p)]).filter(([p, v]) => v && v !== 'none' && v !== 'normal' && v !== 'auto' && v !== '0px' && v !== 'rgba(0, 0, 0, 0)' && v !== '0px none rgb(0, 0, 0)' && v !== '0 1 auto');
    let html = el.outerHTML.replace(/\s+/g, ' ');
    if (html.length > 1500) html = html.slice(0, 1500) + ' …(trimmed)';
    result = { el, sel: selector(el), parent: el.parentElement ? selector(el.parentElement) : '', r, styles, html, png };
    showPanel();
  }

  function promptText(note) {
    const { sel, parent, r, styles, html } = result;
    return `Fix this UI problem on ${location.href}

Problem: ${note || '(describe the problem)'}

Element: \`${sel}\`
Parent: \`${parent}\`
On screen: ${Math.round(r.width)}×${Math.round(r.height)} px at (${Math.round(r.left)}, ${Math.round(r.top)}), viewport ${innerWidth}×${innerHeight}${innerWidth < 600 ? ' (phone width)' : ''}

Computed styles:
${styles.map(([p, v]) => `- ${p}: ${v}`).join('\n')}

HTML:
\`\`\`html
${html}
\`\`\`

A screenshot with the problem circled is attached.`;
  }

  function showPanel() {
    $('.bar').style.display = 'none'; $('.hint').style.display = 'none';
    const p = document.createElement('div'); p.className = 'panel';
    p.innerHTML = `<b>🎯 Found the element</b>${result.png ? '<img>' : '<p>(Screenshot not allowed on this page.)</p>'}
      <code></code><textarea placeholder="What's wrong? e.g. Button text overflows on phone"></textarea>
      <div class="row"><button class="p" data-a="prompt">Copy prompt</button><button data-a="img">Copy screenshot</button><button data-a="dl">Download screenshot</button></div>
      <div class="row"><button data-a="redo">Redo</button><button data-a="close">Close</button></div><div class="ok"></div>`;
    root.appendChild(p);
    if (result.png) p.querySelector('img').src = URL.createObjectURL(result.png);
    p.querySelector('code').textContent = result.sel;
    const ta = p.querySelector('textarea'); ta.focus();
    ta.onkeydown = e => e.stopPropagation();
    const ok = t => { p.querySelector('.ok').textContent = t; };
    p.onclick = async e => {
      const a = e.target.dataset.a; if (!a) return;
      try {
        if (a === 'prompt') { await navigator.clipboard.writeText(promptText(ta.value.trim())); ok('✓ Prompt copied. Paste it into your agent, then paste the screenshot.'); }
        if (a === 'img' && result.png) { await navigator.clipboard.write([new ClipboardItem({ 'image/png': result.png })]); ok('✓ Screenshot copied'); }
        if (a === 'dl' && result.png) { const l = document.createElement('a'); l.href = URL.createObjectURL(result.png); l.download = 'circle-to-fix.png'; l.click(); ok('✓ Saved'); }
      } catch (err) { ok('Copy was blocked here. Use Download instead.'); }
      if (a === 'redo') reset();
      if (a === 'close') close();
    };
  }
  function reset() { result = null; start = cur = null; root.querySelector('.panel')?.remove(); $('.bar').style.display = ''; $('.hint').style.display = ''; host.style.display = ''; redraw(); }
  function close() { removeEventListener('keydown', onKey, true); host.remove(); delete window.__circleToFix; }
  window.__circleToFix = { reset };
})();
