#!/usr/bin/env node
// Promo pictures (1080x1350) for the GPF Journal page: the real app filled with the made-up demo portfolio in promos/posts.mjs.
//   node scripts/shot-promo.mjs <id|all> <outDir>     (no npm packages; needs Chrome)
// Exit 1 if a picture fails.
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { POSTS, DEMO } from '../promos/posts.mjs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const [want, outDir] = process.argv.slice(2); const list = want === 'all' ? POSTS : POSTS.filter(p => p.id === want);
if (!list.length || !outDir) { console.error('usage: shot-promo.mjs <id|all> <outDir>'); process.exit(2); }
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
if (!CHROME) { console.error('ไม่พบ Chrome'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/json', '.jpg': 'image/jpeg' };
let shot = ''; // the app screenshot, shown by /__card
const card = p => `<!doctype html><meta charset=utf-8><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Bai+Jamjuree:wght@600;700&family=IBM+Plex+Sans+Thai:wght@400;500&display=swap">
<style>*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;overflow:hidden;position:relative;color:#fff;font-family:"IBM Plex Sans Thai",sans-serif;background:radial-gradient(900px 620px at 82% 8%,#4a2fb0 0,transparent 70%),linear-gradient(160deg,#1a1240,#0b0719)}
.br{position:absolute;left:72px;top:60px;display:flex;align-items:center;gap:18px;font:700 34px "Bai Jamjuree"}.br img{width:64px;border-radius:14px}
h1{position:absolute;left:72px;right:60px;top:152px;font:700 70px/1.28 "Bai Jamjuree"}h1 span{color:#b9a5ff}
.ph{position:absolute;left:150px;top:372px;width:780px;height:1100px;border-radius:46px;border:10px solid #3a2f73;overflow:hidden;background:#0b0719;box-shadow:0 30px 90px #0009}.ph img{width:100%;display:block}
.tag{position:absolute;right:72px;top:70px;font-size:26px;padding:8px 20px;border-radius:99px;background:#fff;color:#1a1240;font-weight:500}
.ft{position:absolute;left:0;right:0;bottom:0;height:104px;background:#7c5cff;display:flex;align-items:center;justify-content:center;font:700 38px "Bai Jamjuree"}</style>
<div class=br><img src="/icons/icon-192.png">GPF Journal</div><div class=tag>ตัวเลขจากพอร์ตสมมติ</div><h1>${p.head[0]}<br><span>${p.head[1]}</span></h1><div class=ph><img src="data:image/png;base64,${shot}"></div><div class=ft>gpf-journal.mathaday.app</div>`;
const srv = http.createServer((q, s) => { const u = new URL(q.url, 'http://x'); if (u.pathname === '/__card') { s.writeHead(200, { 'content-type': MIME['.html'] }); return s.end(card(POSTS.find(p => p.id === u.searchParams.get('id')))); }
  let f = decodeURIComponent(u.pathname); if (f.endsWith('/')) f += 'index.html'; f = path.join(ROOT, f); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(s); });
let proc;
async function main() {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`; const port = 9400 + Math.floor(Math.random() * 400);
  proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'gpfpromo-'))}`, '--hide-scrollbars', '--no-first-run', '--no-sandbox', '--disable-gpu', '--lang=th-TH', 'about:blank'], { stdio: 'ignore' });
  let tab; for (let i = 0; i < 60 && !tab; i++) { await sleep(250); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} } if (!tab) throw new Error('Chrome เปิดไม่ขึ้น');
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('ws')); });
  let id = 0; const wait = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); const w = wait.get(d.id); if (w) { wait.delete(d.id); d.error ? w[1](new Error(d.error.message)) : w[0](d.result); } };
  const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; wait.set(i, [ok, no]); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable'); await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); fs.mkdirSync(outDir, { recursive: true });
  for (const p of list) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 560, deviceScaleFactor: 2.5, mobile: true });
    await send('Page.navigate', { url: base + '/index.html?' + p.id }); await sleep(2500); await ev(DEMO); await ev(`(()=>{${p.js}})()`); await sleep(p.wait || 900);
    // leave only the part the post is about: scroll it to the top, drop the site bar, header and tab bar
    const found = await ev(`(async()=>{const top=${JSON.stringify(p.top)};const st=document.createElement('style');st.textContent='header,.tabbar,.plan-seg,#proNote,[data-mad-bar],#mad-bar{display:none!important}body{padding-top:0!important}';document.head.append(st);
      for(const e of document.body.children)if(/mad|bar/i.test(e.id+' '+e.className+' '+e.tagName)&&!e.querySelector('main')&&e.tagName!=='SCRIPT')e.style.display='none';
      if(!top)return true;const v=document.querySelector('[data-view]:not([hidden])');const el=[...v.querySelectorAll('h1,h2,h3,h4,b,.eyebrow,span')].find(e=>e.textContent.trim().startsWith(top));if(!el)return false;
      const box=${!!p.exact}?el:el.closest('.card')||el;document.body.style.paddingBottom='900px';await new Promise(r=>setTimeout(r,200));window.scrollTo({top:box.getBoundingClientRect().top+scrollY-14,behavior:'instant'});return true})()`);
    if (!found) throw new Error(`${p.id}: ไม่พบส่วน "${p.top}"`);
    await sleep(500); shot = (await send('Page.captureScreenshot', { format: 'png' })).data;
    await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1350, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `${base}/__card?id=${p.id}` }); await sleep(1200); await ev('document.fonts.ready.then(()=>1)');
    const f = path.join(outDir, p.id + '.png'); fs.writeFileSync(f, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); console.log('บันทึกภาพ ' + f);
  }
}
main().then(() => 0, e => { console.error('แคปภาพไม่สำเร็จ: ' + e.message); return 1; }).then(c => { try { proc?.kill(); } catch {} process.exit(c); });
