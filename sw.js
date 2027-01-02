importScripts('./push-calc.js');
const CACHE = 'gpfj-v71';
const SHELL = ['./', './index.html', './manifest.webmanifest', './member.js', './cloud.js', './rules.js', './tax.js', './push-calc.js', './extras.js', './fund-history.js', './vendor/qrcode.js', './icons/icon-192.png?v=2', './icons/icon-512.png?v=2', './icons/apple-touch-icon.png?v=2', './vendor/pdf.min.mjs', './vendor/pdf.worker.min.mjs'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'gpfj-push').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const net = () => fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; });
  if (u.pathname.includes('/data/') || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) { e.respondWith(net().catch(() => caches.match(e.request))); return; }
  e.respondWith(caches.match(e.request).then(r => r || net()));
});
/* แจ้งเตือน NAV: เซิร์ฟเวอร์ส่งสัญญาณเปล่า เครื่องนี้โหลด NAV แล้วคำนวณจากหน่วยที่แอปเก็บไว้ใน Cache (extras.js) ต้องแสดงแจ้งเตือนทุกครั้งที่ได้สัญญาณ */
async function navPush() {
  let m = { title: 'NAV ใหม่ออกแล้ว', body: 'เปิดแอปดูพอร์ตของคุณ' }, c, snap;
  try {
    c = await caches.open('gpfj-push'); const hit = await c.match('/push-snap'); snap = hit ? await hit.json() : null;
    const j = await (await fetch('./data/nav.json', { cache: 'no-cache' })).json(); m = pushMessage(j.nav || j, snap, Date.now());
  } catch (e) { console.warn(e); }
  await self.registration.showNotification(m.title, { body: m.body, tag: 'nav', icon: './icons/icon-192.png?v=2', badge: './icons/icon-192.png?v=2', lang: 'th' });
  if (m.ended) { await (await self.registration.pushManager.getSubscription())?.unsubscribe(); return; } // หมดสิทธิ์ Pro: บอกครั้งเดียวแล้วเลิกรับ เซิร์ฟเวอร์ลบที่อยู่เองเมื่อส่งไม่ถึง
  if (c && snap && m.snap) await c.put('/push-snap', new Response(JSON.stringify(m.snap), { headers: { 'Content-Type': 'application/json' } }));
}
self.addEventListener('push', e => e.waitUntil(navPush()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => ws[0] ? ws[0].focus() : self.clients.openWindow('./'))); });
