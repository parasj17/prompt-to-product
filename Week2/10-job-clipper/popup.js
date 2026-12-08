// Runs inside the job page: read structured data (JSON-LD JobPosting) first, then fall back to page headings and meta tags.
function detectJob() {
  const out = { role: '', company: '', deadline: '', location: '', found: [] };
  const flat = x => Array.isArray(x) ? x.flatMap(flat) : x && x['@graph'] ? flat(x['@graph']) : [x];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      for (const j of flat(JSON.parse(s.textContent))) {
        if (!j || !String(j['@type']).includes('JobPosting')) continue;
        out.role = out.role || j.title || '';
        out.company = out.company || (j.hiringOrganization && (j.hiringOrganization.name || j.hiringOrganization)) || '';
        if (j.validThrough) out.deadline = String(j.validThrough).slice(0, 10);
        const loc = [].concat(j.jobLocation || [])[0];
        if (loc && loc.address) out.location = [loc.address.addressLocality, loc.address.addressRegion].filter(Boolean).join(', ');
        out.found.push('structured data');
      }
    } catch (e) { }
  }
  const meta = n => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content || '';
  if (!out.role) { out.role = (document.querySelector('h1')?.innerText || meta('og:title') || document.title).trim().split('\n')[0].slice(0, 120); if (out.role) out.found.push('page heading'); }
  if (!out.company) {
    const sel = ['[data-company-name]', '.company-name', '.jobs-unified-top-card__company-name', '.topcard__org-name-link', '[class*="companyName"]', '[class*="company-name"]', '[data-testid*="company"]'];
    for (const q of sel) { const t = document.querySelector(q)?.innerText?.trim(); if (t) { out.company = t.split('\n')[0]; out.found.push('company tag'); break; } }
    if (!out.company) out.company = meta('og:site_name');
  }
  if (!out.deadline) {
    // look for "deadline / apply by / last date" followed by a date in the text
    const m = document.body.innerText.match(/(deadline|apply by|last date|closing date|apply before)[^\n\d]{0,20}(\d{1,2}[\s\-\/.]*(?:[A-Za-z]{3,9}|\d{1,2})[\s\-\/.,]*\d{2,4})/i);
    if (m) { const d = new Date(m[2].replace(/(\d)(st|nd|rd|th)/, '$1')); if (!isNaN(d)) { out.deadline = d.toLocaleDateString('en-CA'); out.found.push('deadline text'); } }
  }
  return out;
}

const $ = id => document.getElementById(id);
(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $('link').value = tab.url || '';
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: detectJob });
    const j = r.result;
    ['role', 'company', 'deadline', 'location'].forEach(k => $(k).value = j[k] || '');
    $('det').textContent = j.found.length ? '✓ Filled in from the page (' + [...new Set(j.found)].join(', ') + '). Check and edit anything.' : '';
    if (!j.found.length) { $('det').className = 'warn'; $('det').textContent = 'Could not detect details here. Type them in.'; }
  } catch (e) { $('det').className = 'warn'; $('det').textContent = 'Chrome blocks reading this page. Type the details in.'; }
  $('role').focus();
})();
$('f').onsubmit = async e => {
  e.preventDefault();
  const { jobs = [] } = await chrome.storage.local.get('jobs');
  jobs.push({ id: Date.now().toString(36), role: $('role').value.trim(), company: $('company').value.trim(), link: $('link').value.trim(), deadline: $('deadline').value, location: $('location').value.trim(), status: $('status').value, notes: $('notes').value.trim(), added: new Date().toLocaleDateString('en-CA') });
  await chrome.storage.local.set({ jobs });
  chrome.runtime.sendMessage('check');
  $('f').innerHTML = '<p style="font-size:15px;text-align:center;padding:20px 0">✅ Saved to your board</p><a href="#" id="board">Open my board →</a>';
  $('board').onclick = openBoard;
};
const openBoard = e => { e.preventDefault(); chrome.tabs.create({ url: chrome.runtime.getURL('board.html') }); };
$('board').onclick = openBoard;
