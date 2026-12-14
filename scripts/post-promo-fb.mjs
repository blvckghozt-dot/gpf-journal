#!/usr/bin/env node
// Post one feature promo (promos/posts.mjs) to the GPF Journal page on days without a new NAV (weekends, holidays, late NAV).
// Runs in GitHub Actions right after the office PC pushes data/nav-log.json (see .github/workflows/post-promo-fb.yml). No Claude.
//
//   node scripts/post-promo-fb.mjs --pick                     prints the post id to use, or nothing when there is nothing to post
//   node scripts/post-promo-fb.mjs --id <id> --image <png> [--dry-run]
//
// Env: GPF_FB_PAGE_ID, GPF_FB_PAGE_TOKEN (GitHub secrets; never printed)
// State: state/fb-promo-posted.json  { "posted": { "<thai date>": { post, id, at } } }  one promo a day, oldest post first.
import fs from 'node:fs';
import path from 'node:path';
import { POSTS, postText } from '../promos/posts.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const STATE_FILE = path.join(ROOT, 'state', 'fb-promo-posted.json');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const th = t => new Date(new Date(t).getTime() + 7 * 36e5).toISOString();
const thaiDay = t => th(t).slice(0, 10), thaiHour = t => +th(t).slice(11, 13);

// '' = post; otherwise the reason to skip
export function skipReason({ runs, navPosted, promoPosted, now }) {
  const day = thaiDay(now), h = thaiHour(now);
  if (promoPosted[day]) return 'วันนี้โพสต์โปรโมตไปแล้ว';
  if (h < 7 || h >= 22) return 'นอกเวลา 07:00-22:00';
  const today = runs.filter(r => thaiDay(r.at) === day);
  if (!today.length) return 'วันนี้คอมออฟฟิศยังไม่ได้เช็ก NAV';
  if (today.some(r => r.status !== 'same')) return 'วันนี้มี NAV ใหม่ หรือผลเช็ก NAV ไม่ปกติ';
  if (!navPosted[today[0].date]) return `NAV ${today[0].date} ยังไม่ได้โพสต์ ให้โพสต์ NAV ก่อน`;
  return '';
}
export function nextPost(promoPosted) {
  const last = {}; for (const [d, x] of Object.entries(promoPosted)) if (!(last[x.post] > d)) last[x.post] = d;
  return POSTS.map((p, i) => ({ p, i, l: last[p.id] || '' })).sort((a, b) => a.l < b.l ? -1 : a.l > b.l ? 1 : a.i - b.i)[0].p;
}

async function main() {
  const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const state = readJson(STATE_FILE, { posted: {} }); state.posted ||= {};
  const why = () => skipReason({ runs: readJson(path.join(ROOT, 'data', 'nav-log.json'), {}).runs || [], navPosted: readJson(path.join(ROOT, 'state', 'fb-nav-posted.json'), {}).posted || {}, promoPosted: state.posted, now: Date.now() });
  if (args.includes('--pick')) {
    const w = args.includes('--force') ? '' : why(); if (w) { console.error('ข้าม: ' + w); return; }
    console.log(nextPost(state.posted).id); return;
  }
  const post = POSTS.find(p => p.id === opt('--id')), img = opt('--image');
  if (!post || !img || !fs.existsSync(img)) { console.error('ต้องมี --id ที่ถูกต้อง และ --image ที่มีไฟล์จริง'); process.exit(1); }
  const text = postText(post);
  if (args.includes('--dry-run')) { console.log('--- DRY RUN: จะโพสต์ข้อความนี้ ---\n' + text); return; }
  const w = why(); if (w) { console.log('ข้าม: ' + w); return; }
  const id = process.env.GPF_FB_PAGE_ID, token = process.env.GPF_FB_PAGE_TOKEN;
  if (!id || !token) { console.log('ยังไม่ได้ตั้ง GPF_FB_PAGE_ID / GPF_FB_PAGE_TOKEN ข้ามการโพสต์'); return; }
  const form = new FormData(); form.set('caption', text); form.set('access_token', token);
  form.set('source', new Blob([fs.readFileSync(img)], { type: 'image/png' }), 'promo.png');
  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(id)}/photos`, { method: 'POST', body: form });
  const body = await res.json().catch(() => ({}));
  // print only the error message, never the request (it carries the token)
  if (!res.ok || !(body.post_id || body.id)) { console.error(`โพสต์ไม่สำเร็จ (${res.status}): ${body.error?.message || 'ไม่ทราบสาเหตุ'}`); process.exit(1); }
  state.posted[thaiDay(Date.now())] = { post: post.id, id: body.post_id || body.id, at: new Date().toISOString() };
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1), 'utf8');
  console.log(`โพสต์โปรโมต "${post.id}" แล้ว: ${body.post_id || body.id}`);
}
if (process.argv[1] && path.basename(process.argv[1]) === 'post-promo-fb.mjs') main();
