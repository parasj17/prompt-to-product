// Injected into the chat page. Finds each message, works out who wrote it, and converts its HTML to Markdown.
(() => {
  const SITES = [
    { name: 'ChatGPT', test: /chatgpt\.com|chat\.openai\.com/, find: () => [...document.querySelectorAll('[data-message-author-role]')].map(el => ({ role: el.dataset.messageAuthorRole === 'user' ? 'user' : 'assistant', el: el.querySelector('.markdown') || el.querySelector('.whitespace-pre-wrap') || el })) },
    { name: 'Claude', test: /claude\.ai/, find: () => [...document.querySelectorAll('[data-testid="user-message"], .font-claude-response, .font-claude-message')].filter(el => !el.parentElement.closest('.font-claude-response, .font-claude-message')).map(el => ({ role: el.matches('[data-testid="user-message"]') ? 'user' : 'assistant', el })) },
    { name: 'Gemini', test: /gemini\.google\.com/, find: () => [...document.querySelectorAll('user-query, model-response')].map(el => ({ role: el.tagName === 'USER-QUERY' ? 'user' : 'assistant', el: el.querySelector('.query-text, message-content') || el })) },
    { name: 'DeepSeek', test: /chat\.deepseek\.com/, find: () => [...document.querySelectorAll('.ds-markdown, [class*="fbb737a4"]')].map(el => ({ role: el.classList.contains('ds-markdown') ? 'assistant' : 'user', el })) },
  ];
  const site = SITES.find(s => s.test.test(location.host));
  if (!site) return { error: 'This site is not supported yet. Open ChatGPT, Claude, Gemini or DeepSeek.' };

  function md(node, ctx = { list: [] }) {
    if (node.nodeType === 3) return node.textContent.replace(/\s+/g, ' ');
    if (node.nodeType !== 1) return '';
    const el = node, tag = el.tagName.toLowerCase();
    if (['button', 'svg', 'style', 'script', 'nav'].includes(tag) || el.getAttribute('aria-hidden') === 'true' && tag !== 'span') return '';
    const kids = () => [...el.childNodes].map(n => md(n, ctx)).join('');
    switch (tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': return `\n\n${'#'.repeat(+tag[1])} ${kids().trim()}\n\n`;
      case 'p': return `\n\n${kids().trim()}\n\n`;
      case 'br': return '  \n';
      case 'hr': return '\n\n---\n\n';
      case 'strong': case 'b': { const t = kids().trim(); return t ? `**${t}**` : ''; }
      case 'em': case 'i': { const t = kids().trim(); return t ? `*${t}*` : ''; }
      case 'del': case 's': return `~~${kids()}~~`;
      case 'a': return `[${kids().trim()}](${el.href})`;
      case 'img': return el.alt ? `![${el.alt}](${el.src})` : '';
      case 'code': return el.closest('pre') ? el.textContent : '`' + el.textContent + '`';
      case 'pre': {
        const code = el.querySelector('code') || el;
        const lang = ([...code.classList].find(c => c.startsWith('language-')) || '').slice(9) ||
          (el.closest('[class*="code"]')?.querySelector('[class*="lang"], .text-xs, span')?.textContent || '').trim().toLowerCase().replace(/[^a-z0-9+#-]/g, '').slice(0, 15);
        return `\n\n\`\`\`${lang}\n${code.textContent.replace(/\n$/, '')}\n\`\`\`\n\n`;
      }
      case 'blockquote': return '\n\n' + kids().trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n';
      case 'ul': case 'ol': {
        ctx.list.push({ type: tag, n: +(el.getAttribute('start') || 1) });
        const out = [...el.children].filter(c => c.tagName === 'LI').map(li => md(li, ctx)).join('');
        ctx.list.pop();
        return (ctx.list.length ? '\n' : '\n\n') + out + (ctx.list.length ? '' : '\n');
      }
      case 'li': {
        const L = ctx.list[ctx.list.length - 1] || { type: 'ul', n: 1 }, depth = '   '.repeat(ctx.list.length - 1);
        const bullet = L.type === 'ol' ? `${L.n++}.` : '-';
        const body = kids().replace(/\n{3,}/g, '\n\n').trim().split('\n').map((l, i) => i ? depth + '   ' + l : l).join('\n');
        return `${depth}${bullet} ${body}\n`;
      }
      case 'table': {
        const rows = [...el.querySelectorAll('tr')].map(tr => [...tr.children].map(td => md(td, ctx).replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim()));
        if (!rows.length) return '';
        const w = Math.max(...rows.map(r => r.length)), pad = r => [...r, ...Array(w - r.length).fill('')];
        return '\n\n' + [pad(rows[0]), Array(w).fill('---'), ...rows.slice(1).map(pad)].map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n\n';
      }
      default: return kids();
    }
  }
  const clean = s => s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const msgs = site.find().map(m => ({ role: m.role, md: clean(md(m.el)), html: m.el.innerHTML })).filter(m => m.md);
  const title = (document.title || 'chat').replace(/\s*[-|–]\s*(ChatGPT|Claude|Gemini|DeepSeek).*$/i, '').replace(/^(ChatGPT|Claude|Gemini)\s*[-|–]\s*/i, '').trim() || site.name + ' chat';
  return { site: site.name, title, url: location.href, msgs };
})();
