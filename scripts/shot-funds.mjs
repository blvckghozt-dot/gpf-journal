#!/usr/bin/env node
// Screenshot of the app's "กองทุน" (funds) tab for the daily Facebook NAV post. No npm packages:
// drives the Chrome already installed (GitHub ubuntu runners and the office PC) over DevTools.
// Serves this repo from a throw-away local server, so the picture shows the NAV just pushed (not the older deployed site).
//
//   node scripts/shot-funds.mjs <out.png> [--url https://gpf-journal.mathaday.app]   (--url = use a live site instead)
// Output 1290x1620 (4:5). Exit 1 if anything fails (the caller then posts text only).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const args = process.argv.slice(2);
const ui = args.indexOf('--url');
const liveUrl = ui >= 0 ? args[ui + 1] : null;
const out = args.find((a, i) => !a.startsWith('--') && i !== ui + 1 || (ui < 0 && !a.startsWith('--')));
if (!out) { console.error('usage: shot-funds.mjs <out.png> [--url URL]'); process.exit(2); }

const CHROME = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if (!CHROME) { console.error('ไม่พบ Chrome'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/json', '.css': 'text/css' };

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

async function main() {
  const srv = liveUrl ? null : await serve();
  const url = liveUrl || `http://127.0.0.1:${srv.address().port}/index.html`;
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'gpfshot-'))}`,
    '--hide-scrollbars', '--no-first-run', '--no-sandbox', '--disable-gpu', '--lang=th-TH', 'about:blank'], { stdio: 'ignore' });
  try {
    let tab;
    for (let i = 0; i < 60 && !tab; i++) {
      await sleep(250);
      try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {}
    }
    if (!tab) throw new Error('Chrome เปิดไม่ขึ้น');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('ws')); });
    let id = 0; const wait = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { const [ok, no] = wait.get(d.id); wait.delete(d.id); d.error ? no(new Error(d.error.message)) : ok(d.result); } };
    const send = (method, params = {}) => new Promise((ok, no) => { const i = ++id; wait.set(i, [ok, no]); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 540, deviceScaleFactor: 3, mobile: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); // same look on every machine
    await send('Page.navigate', { url });
    await sleep(2500);
    await ev(`document.querySelector('[data-tab=funds]').click()`);
    await sleep(1200);
    // rank by the latest day's change, hide the Pro banner / sort chips / bottom bar so more rows fit
    await ev(`(()=>{
      const btn=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='ล่าสุด'); if(!btn) throw new Error('ไม่พบปุ่ม ล่าสุด'); btn.click();
      const hide=e=>e&&(e.style.display='none');
      const pro=[...document.querySelectorAll('div,section')].find(e=>e.children.length&&e.innerText.trim().startsWith('📢')&&e.innerText.length<200); hide(pro);
      const chip=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='เหมาะกับระยะเวลา'); if(chip) hide(chip.parentElement);
      hide(document.querySelector('nav'));
      window.scrollTo(0,0);
    })()`);
    await sleep(800);
    const rows = await ev(`document.querySelectorAll('table tr').length`);
    if (rows < 8) throw new Error('ตารางกองทุนว่าง (พบ ' + rows + ' แถว)');
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, Buffer.from(r.data, 'base64'));
    console.log('บันทึกภาพ ' + out);
  } finally {
    try { proc.kill(); } catch {}
    srv?.close();
  }
}

main().then(() => process.exit(0), e => { console.error('แคปภาพไม่สำเร็จ: ' + e.message); process.exit(1); });
