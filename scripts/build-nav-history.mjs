// node scripts/build-nav-history.mjs <raw.json> : สร้าง data/nav-history.json (NAV รายวันย้อนหลังทุกแผน)
// raw.json = {"2566-02-28": [[UNIT_COST1..16], ...]} จากตาราง "ระบุเดือน" ในหน้า memberfund ของ กบข. (เปิดในเบราว์เซอร์)
// หยุดถ้าค่าไม่ตรงกับ NAV ทางการที่แอปมีอยู่แล้ว จึงไม่มีทางใส่ราคาสลับแผน
import fs from 'node:fs';
const COL = ['ลงทุนพื้นฐานทั่วไป', 'เชิงรุก 35', 'ตราสารหนี้', 'เงินฝากและตราสารหนี้ระยะสั้น', 'เชิงรุก 20', 'เชิงรุก 65', 'หุ้นไทย', 'กองทุนอสังหาริมทรัพย์ไทย', 'หุ้นต่างประเทศ', null, 'ตราสารหนี้ต่างประเทศ', 'ทองคำ', 'เชิงรุก 75', 'กองทุนรวมวายุภักษ์', 'เกษียณสบายใจ 2569', 'การลงทุนตามหลักชะรีอะฮ์'];
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root), 'utf8');
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), use = COL.map((p, i) => [p, i]).filter(x => x[0]), problems = [];
const known = {...JSON.parse(read('index.html').match(/const NAV_OFFICIAL=(\{.*?\}\});/s)[1])};
for (const [d, o] of Object.entries(JSON.parse(read('data/nav.json')).nav)) known[d] = {...known[d], ...o.values};
const rows = []; let checked = 0;
for (const d of Object.keys(raw).sort()) {
  const same = raw[d]; if (same.length > 1 && same.some(r => JSON.stringify(r) !== JSON.stringify(same[0]))) problems.push(`${d}: มีหลายแถวค่าไม่ตรงกัน`);
  const v = use.map(([, i]) => same[0][i]); rows.push([d, ...v]);
  for (const [p, x] of Object.entries(known[d] || {})) { const j = use.findIndex(u => u[0] === p); if (j < 0) continue; checked++; if (Math.abs(v[j] - x) > 0.00011) problems.push(`${d} ${p}: เว็บ ${v[j]} แอป ${x}`); }
}
use.forEach(([p], j) => { let a = null; for (const r of rows) { const x = r[j + 1]; if (!(x > 0)) continue; if (a && Math.abs(x / a[1] - 1) > .12) problems.push(`${r[0]} ${p}: เปลี่ยน ${((x / a[1] - 1) * 100).toFixed(1)}% จาก ${a[0]}`); a = [r[0], x]; } });
console.log(`${rows.length} วัน ${rows[0][0]} ถึง ${rows.at(-1)[0]} · เทียบกับที่แอปมี ${checked} ค่า · ไม่ผ่าน ${problems.length}`); if (problems.length) { console.log(problems.slice(0, 40).join('\n')); if (!process.argv.includes('--force')) process.exit(1); }
fs.writeFileSync(new URL('data/nav-history.json', root), `{"source":"https://www.gpf.or.th/thai2019/About/main.php?page=memberfund","plans":${JSON.stringify(use.map(u => u[0]))},"rows":[\n${rows.map(r => JSON.stringify(r).replace(/null/g, '0')).join(',\n')}\n]}\n`);
