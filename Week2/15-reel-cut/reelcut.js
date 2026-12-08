#!/usr/bin/env node
/*
  Reel Cut: turn a raw talking video (that YOU filmed) into a ≤60 s vertical reel.
  Steps:  1) transcribe with word timestamps (whisper.cpp, offline)
          2) build an edit plan: cut silences, filler words and retakes, keep whole sentences, fit in 60 s
          3) show the plan (plan.html + terminal) and wait for you to approve or edit plan.json
          4) render with ffmpeg: 9:16 crop, burned-in captions with the spoken word highlighted, title card, audio fades
  Usage:  node reelcut.js my-video.mp4 [--title "Agents do the work"] [--cropx 0.5] [--max 60] [--yes]
*/
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), readline = require('readline');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const input = args.find(a => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
if (!input || !fs.existsSync(input)) { console.log('Usage: node reelcut.js my-video.mp4 [--title "My title"] [--cropx 0.5] [--max 60] [--yes]'); process.exit(1); }
const TOOLS = path.join(__dirname, 'tools'), ff = path.join(TOOLS, 'ffmpeg.exe'), fp = path.join(TOOLS, 'ffprobe.exe'), wh = path.join(TOOLS, 'whisper-cli.exe'), model = path.join(TOOLS, 'ggml-base.en.bin');
for (const f of [ff, fp, wh, model]) if (!fs.existsSync(f)) { console.log('Missing ' + f + '\nRun setup.ps1 first.'); process.exit(1); }

const TITLE = opt('title', ''), CROPX = Math.min(1, Math.max(0, +opt('cropx', 0.5))), MAX = +opt('max', 60), TITLE_LEN = TITLE ? 2 : 0;
const work = path.join(path.dirname(path.resolve(input)), path.basename(input, path.extname(input)) + '_reelcut');
fs.mkdirSync(work, { recursive: true });
const run = (bin, a, o = {}) => execFileSync(bin, a, { stdio: o.quiet ? 'pipe' : 'inherit', cwd: work, maxBuffer: 1 << 26 });
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/* ---------- 1. transcribe ---------- */
const info = JSON.parse(execFileSync(fp, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', input]).toString());
const vs = info.streams.find(s => s.codec_type === 'video'), DUR = +info.format.duration;
console.log(`\n🎬 ${path.basename(input)} · ${fmt(DUR)} · ${vs.width}×${vs.height}`);
const wordsFile = path.join(work, 'words.json');
if (!fs.existsSync(wordsFile)) {
  console.log('🎧 Transcribing offline (this takes a minute or two)…');
  run(ff, ['-y', '-v', 'error', '-i', path.resolve(input), '-ar', '16000', '-ac', '1', 'audio.wav']);
  run(wh, ['-m', model, '-f', 'audio.wav', '-ml', '1', '-sow', '-oj', '-of', 'whisper', '-np'], { quiet: true });
  const segs = JSON.parse(fs.readFileSync(path.join(work, 'whisper.json'), 'utf8')).transcription;
  const words = segs.map(s => ({ w: s.text.trim(), a: s.offsets.from / 1000, b: s.offsets.to / 1000 })).filter(x => x.w && !/^\[.*\]$/.test(x.w));
  fs.writeFileSync(wordsFile, JSON.stringify(words, null, 1));
}
const words = JSON.parse(fs.readFileSync(wordsFile, 'utf8'));

/* ---------- 2. edit plan ---------- */
const FILLERS = new Set(['um', 'umm', 'uh', 'uhh', 'erm', 'er', 'ah', 'hmm', 'mm', 'like,', 'basically,', 'so,']);
const norm = w => w.toLowerCase().replace(/[^a-z0-9']/g, '');
// sentences
const sents = []; let cur = [];
for (const w of words) { cur.push(w); if (/[.!?]$/.test(w.w)) { sents.push(cur); cur = []; } }
if (cur.length) sents.push(cur);
const cuts = [];
// retakes: if a sentence is mostly repeated by the next one, keep only the later take
const sim = (A, B) => { const a = new Set(A.map(x => norm(x.w))), b = B.map(x => norm(x.w)); return b.filter(x => a.has(x)).length / Math.max(a.size, b.length); };
const keepS = sents.map((s, i) => !(i + 1 < sents.length && s.length > 3 && sim(s, sents[i + 1]) > 0.6));
sents.forEach((s, i) => { if (!keepS[i]) cuts.push({ a: s[0].a, b: s[s.length - 1].b, why: `retake: "${s.map(x => x.w).join(' ').slice(0, 50)}"` }); });
// build kept segments from kept sentences, dropping filler words and shrinking long pauses
let segs = [];
const plannedSents = [];
for (let i = 0; i < sents.length; i++) {
  if (!keepS[i]) continue;
  const kept = sents[i].filter((w, k, arr) => {
    const f = FILLERS.has(w.w.toLowerCase()) || FILLERS.has(norm(w.w));
    if (f) cuts.push({ a: w.a, b: w.b, why: `filler "${w.w}"` });
    return !f;
  });
  if (kept.length) plannedSents.push(kept);
}
// fit in MAX seconds: keep whole sentences, in order, until the time runs out (no sentence is cut off)
const PAD = 0.12, budget = MAX - TITLE_LEN - 0.3;
let used = 0; const finalSents = [];
for (const s of plannedSents) {
  let len = 0, prev = null;
  for (const w of s) { len += (w.b - w.a) + (prev ? Math.min(0.25, Math.max(0, w.a - prev.b)) : 2 * PAD); prev = w; }
  if (used + len > budget) { cuts.push({ a: s[0].a, b: s[s.length - 1].b, why: `over ${MAX}s: "${s.map(x => x.w).join(' ').slice(0, 40)}…"` }); continue; }
  used += len; finalSents.push(s);
}
for (const s of finalSents) {
  let segA = Math.max(0, s[0].a - PAD), last = s[0];
  for (const w of s.slice(1)) {
    const gap = w.a - last.b;
    if (gap > 0.45) { segs.push({ a: segA, b: last.b + PAD }); cuts.push({ a: last.b + PAD, b: w.a - PAD, why: `${gap.toFixed(1)} s silence` }); segA = w.a - PAD; }
    last = w;
  }
  segs.push({ a: segA, b: Math.min(DUR, last.b + PAD) });
}
// silences between sentences
for (let i = 1; i < segs.length; i++) if (segs[i].a - segs[i - 1].b > 0.45) cuts.push({ a: segs[i - 1].b, b: segs[i].a, why: `${(segs[i].a - segs[i - 1].b).toFixed(1)} s pause/cut` });
// merge touching segments
segs.sort((x, y) => x.a - y.a); const merged = [];
for (const s of segs) { const p = merged[merged.length - 1]; if (p && s.a <= p.b + 0.05) p.b = Math.max(p.b, s.b); else merged.push({ ...s }); }
const plan = { input: path.resolve(input), title: TITLE, cropx: CROPX, keep: merged.map(s => ({ a: +s.a.toFixed(2), b: +s.b.toFixed(2) })), cuts: cuts.sort((x, y) => x.a - y.a).map(c => ({ ...c, a: +c.a.toFixed(2), b: +c.b.toFixed(2) })) };
const planFile = path.join(work, 'plan.json');
fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));

/* ---------- 3. show the plan ---------- */
function showPlan(p) {
  const total = p.keep.reduce((t, s) => t + s.b - s.a, 0) + TITLE_LEN;
  console.log(`\n📝 EDIT PLAN · ${fmt(DUR)} → ${fmt(total)} (${p.keep.length} pieces kept)`);
  const W = 60, bar = [...Array(W)].map((_, i) => { const t = (i + .5) / W * DUR; return p.keep.some(s => t >= s.a && t < s.b) ? '█' : '░'; }).join('');
  console.log('   ' + bar + '\n   █ stays · ░ gets cut\n');
  p.cuts.slice(0, 25).forEach(c => console.log(`   ✂ ${fmt(c.a)}  ${c.why}`));
  if (p.cuts.length > 25) console.log(`   …and ${p.cuts.length - 25} more (see plan.html)`);
  const html = `<!DOCTYPE html><meta charset="utf-8"><title>Edit plan</title><body style="font:15px system-ui;max-width:900px;margin:30px auto;padding:0 20px">
  <h2>${path.basename(input)} · ${fmt(DUR)} → ${fmt(total)}</h2><div style="position:relative;height:36px;border-radius:8px;overflow:hidden;background:repeating-linear-gradient(45deg,#e5e7eb 0 6px,#f8fafc 6px 12px)">
  ${p.keep.map(s => `<div style="position:absolute;top:0;bottom:0;left:${s.a / DUR * 100}%;width:${(s.b - s.a) / DUR * 100}%;background:#dc2626"></div>`).join('')}</div>
  <p>Red stays. Hatched gets cut. Edit <code>plan.json</code> (the "keep" list) to change it, then answer the prompt in the terminal.</p>
  <ul>${p.cuts.map(c => `<li><b>${fmt(c.a)}</b> · ${c.why.replace(/</g, '&lt;')}</li>`).join('')}</ul></body>`;
  fs.writeFileSync(path.join(work, 'plan.html'), html);
  console.log(`\n   Full plan: ${path.join(work, 'plan.html')}`);
  return total;
}
let total = showPlan(plan);

/* ---------- 4. render ---------- */
function render(p) {
  // captions: remap kept word times onto the new timeline; ≤4 words per caption; spoken word turns yellow (karaoke)
  const remap = t => { let acc = TITLE_LEN; for (const s of p.keep) { if (t >= s.a && t <= s.b) return acc + (t - s.a); acc += s.b - s.a; } return null; };
  const kw = words.filter(w => !FILLERS.has(w.w.toLowerCase()) && !FILLERS.has(norm(w.w))).map(w => ({ ...w, na: remap(w.a), nb: remap(w.b) })).filter(w => w.na !== null && w.nb !== null);
  const lines = []; let ln = [];
  for (const w of kw) { if (ln.length && (ln.length >= 4 || w.na - ln[0].na > 1.8 || w.na - ln[ln.length - 1].nb > 0.4)) { lines.push(ln); ln = []; } ln.push(w); if (/[.!?,]$/.test(w.w)) { lines.push(ln); ln = []; } }
  if (ln.length) lines.push(ln);
  const ts = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };
  const ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Arial,78,&H0000D7FF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,2,2,60,60,420,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` +
    lines.map(l => `Dialogue: 0,${ts(l[0].na)},${ts(l[l.length - 1].nb + 0.15)},Cap,,0,0,0,,` + l.map((w, i) => `{\\k${Math.max(1, Math.round(((l[i + 1]?.na ?? w.nb) - w.na) * 100))}}${w.w.replace(/[{}]/g, '')} `).join('').trim()).join('\n') + '\n';
  fs.writeFileSync(path.join(work, 'captions.ass'), ass);
  fs.writeFileSync(path.join(work, 'captions.srt'), lines.map((l, i) => `${i + 1}\n${ts(l[0].na).replace('.', ',')}0 --> ${ts(l[l.length - 1].nb).replace('.', ',')}0\n${l.map(w => w.w).join(' ')}\n`).join('\n'));

  const n = p.keep.length, out = 'reel.mp4', len = p.keep.reduce((t, s) => t + s.b - s.a, 0);
  const cropW = Math.round(vs.height * 9 / 16 / 2) * 2, cropExpr = vs.width > cropW ? `crop=${cropW}:ih:${Math.round((vs.width - cropW) * p.cropx)}:0,` : '';
  let f = p.keep.map((s, i) => `[0:v]trim=start=${s.a}:end=${s.b},setpts=PTS-STARTPTS[v${i}];[0:a]atrim=start=${s.a}:end=${s.b},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${Math.max(0, s.b - s.a - 0.03)}:d=0.03[a${i}];`).join('');
  f += p.keep.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${n}:v=1:a=1[cv][ca];`;
  f += `[cv]${cropExpr}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30[sv];`;
  if (TITLE_LEN) {
    const esc = s => s.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\u2019").replace(/%/g, '\\%');
    f += `color=c=0x111827:s=1080x1920:d=${TITLE_LEN}:r=30,drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='${esc(TITLE)}':fontcolor=white:fontsize=88:x=(w-text_w)/2:y=(h-text_h)/2,setsar=1,format=yuv420p,fade=t=out:st=${TITLE_LEN - 0.4}:d=0.4[tv];`;
    f += `anullsrc=r=48000:cl=stereo,atrim=0:${TITLE_LEN}[ta];[ca]aresample=48000,aformat=channel_layouts=stereo[ca2];[sv]format=yuv420p[sv2];[tv][ta][sv2][ca2]concat=n=2:v=1:a=1[jv][ja];`;
  } else f += `[sv]format=yuv420p[jv];[ca]aresample=48000[ja];`;
  const T = len + TITLE_LEN;
  f += `[jv]subtitles=captions.ass[ov];[ja]afade=t=in:st=0:d=0.4,afade=t=out:st=${(T - 0.8).toFixed(2)}:d=0.8,loudnorm=I=-16:TP=-1.5[oa]`;
  fs.writeFileSync(path.join(work, 'filter.txt'), f);
  console.log('\n🎞  Rendering…');
  run(ff, ['-y', '-v', 'error', '-stats', '-i', p.input, '-filter_complex_script', 'filter.txt', '-map', '[ov]', '-map', '[oa]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out]);
  const d = +JSON.parse(execFileSync(fp, ['-v', 'error', '-print_format', 'json', '-show_format', path.join(work, out)]).toString()).format.duration;
  console.log(`\n✅ ${path.join(work, out)} · ${d.toFixed(1)} s · 1080×1920 · captions in captions.srt for the hand check`);
  if (d > MAX + 0.5) console.log('⚠ Longer than the limit. Remove a piece from plan.json and run again.');
}

if (args.includes('--yes')) render(plan);
else {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = () => rl.question(`\nRender this plan? [y] render · [e] I edited plan.json, reload · [n] stop: `, a => {
    a = a.trim().toLowerCase();
    if (a === 'e') { const p = JSON.parse(fs.readFileSync(planFile, 'utf8')); Object.assign(plan, p); total = showPlan(plan); return ask(); }
    rl.close(); if (a === 'y' || a === '') render(plan); else console.log('Stopped. Nothing was cut.');
  });
  ask();
}
