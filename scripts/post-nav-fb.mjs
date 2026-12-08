#!/usr/bin/env node
// Post the latest NAV in data/nav.json to the GPF Journal Facebook Page.
// Runs in GitHub Actions after the office PC pushes a new NAV (see .github/workflows/post-nav-fb.yml).
// No Claude, no dependencies: the text is built only from data/nav.json, so numbers always match the site.
//
//   node scripts/post-nav-fb.mjs [--dry-run] [--date 2569-12-03] [--image funds.png]
//   --image: app screenshot (scripts/shot-funds.mjs) posted as a photo with the text as caption; if the file is missing
//   or the photo upload fails, falls back to a text-only post so the daily NAV is never skipped.
//
// Env: GPF_FB_PAGE_ID, GPF_FB_PAGE_TOKEN (GitHub secrets; never printed)
// State: state/fb-nav-posted.json  { "posted": { "<nav date>": { id, at } } }  prevents double posts.
// Exit 0 = posted / dry-run / nothing to do / secrets not set yet. Exit 1 = Graph API error.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const NAV_FILE = path.join(ROOT, 'data', 'nav.json');
const STATE_FILE = path.join(ROOT, 'state', 'fb-nav-posted.json');
const SITE = 'https://gpf-journal.mathaday.app';
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const di = args.indexOf('--date');
const wantDate = di >= 0 ? args[di + 1] : null;
const ii = args.indexOf('--image');
const imageFile = ii >= 0 && fs.existsSync(args[ii + 1]) ? args[ii + 1] : null;

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const thaiDate = k => { const [y, m, d] = k.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

export function buildText(nav, date) {
  const keys = Object.keys(nav).sort();
  const prev = keys.filter(k => k < date).at(-1);
  const cur = nav[date].values, pv = prev ? nav[prev].values : {};
  const lines = [`📈 NAV กบข. ประจำวันที่ ${thaiDate(date)}`, ''];
  for (const [plan, v] of Object.entries(cur)) {
    let chg = '';
    if (pv[plan]) {
      const p = (v / pv[plan] - 1) * 100;
      chg = Math.abs(p) < 0.005 ? '  (–)' : `  (${p > 0 ? '▲' : '▼'}${Math.abs(p).toFixed(2)}%)`;
    }
    lines.push(`• ${plan}: ${v.toFixed(4)}${chg}`);
  }
  lines.push('', prev ? `% เทียบกับ NAV วันที่ ${thaiDate(prev)}` : '', `👉 ลองใช้ GPF Journal ติดตามเงิน กบข. ของคุณเอง: ${SITE}`, '',
    'ข้อมูลทั่วไป ไม่ใช่คำแนะนำการลงทุน ผลตอบแทนในอดีตไม่ได้รับประกันอนาคต ตรวจสอบข้อมูลทางการกับ กบข. อีกครั้ง',
    '#กบข #GPF #NAV');
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim();
}

async function main() {
  const nav = readJson(NAV_FILE, {}).nav || {};
  const date = wantDate || Object.keys(nav).sort().at(-1);
  if (!date || !nav[date]) { console.log('ไม่พบ NAV' + (date ? ' วันที่ ' + date : '')); return; }
  const state = readJson(STATE_FILE, { posted: {} });
  state.posted ||= {};
  if (state.posted[date] && !dry) { console.log(`NAV ${date} โพสต์ไปแล้ว ข้าม`); return; }

  const text = buildText(nav, date);
  if (dry) { console.log('--- DRY RUN: จะโพสต์ข้อความนี้ ---\n' + text); return; }

  const id = process.env.GPF_FB_PAGE_ID, token = process.env.GPF_FB_PAGE_TOKEN;
  if (!id || !token) { console.log('ยังไม่ได้ตั้ง GPF_FB_PAGE_ID / GPF_FB_PAGE_TOKEN ข้ามการโพสต์'); return; }

  const api = edge => `https://graph.facebook.com/v21.0/${encodeURIComponent(id)}/${edge}`;
  const call = async (edge, init) => { const r = await fetch(api(edge), { method: 'POST', ...init }); return [r, await r.json().catch(() => ({}))]; };
  const textPost = () => call('feed', { headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ message: text, access_token: token }) });

  let res, body;
  if (imageFile) {
    const form = new FormData();
    form.set('caption', text);
    form.set('access_token', token);
    form.set('source', new Blob([fs.readFileSync(imageFile)], { type: 'image/png' }), 'nav.png');
    [res, body] = await call('photos', { body: form });
    if (!res.ok || !(body.post_id || body.id)) {
      console.error(`โพสต์ภาพไม่สำเร็จ (${res.status}): ${body.error?.message || 'ไม่ทราบสาเหตุ'} → โพสต์เป็นข้อความแทน`);
      [res, body] = await textPost();
    } else body.id = body.post_id || body.id;
  } else [res, body] = await textPost();
  if (!res.ok || !body.id) {
    // print only the error message, never the request (it carries the token)
    console.error(`โพสต์ไม่สำเร็จ (${res.status}): ${body.error?.message || 'ไม่ทราบสาเหตุ'}`);
    process.exit(1);
  }
  state.posted[date] = { id: body.id, at: new Date().toISOString() };
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1), 'utf8');
  console.log(`โพสต์ NAV ${date} แล้ว: ${body.id}`);
}

main();
