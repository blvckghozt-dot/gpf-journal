/* ประวัติราคา NAV รายวันของแต่ละแผน (เปิดจากชื่อแผนในตารางหน้ากองทุน)
   ข้อมูล: data/nav-history.json จากหน้า "มูลค่ากองทุน" ของ กบข. (สร้างด้วย scripts/build-nav-history.mjs) ต่อด้วย NAV ใหม่ที่แอปมีอยู่แล้ว
   ใช้กับหน้านี้ ตารางเปรียบเทียบแผน กราฟเทียบแผน ผลย้อนหลังของคนใช้แบบเร็ว และเส้นกราฟแนวโน้มพอร์ต (portDaily) · ยอดและกำไรของพอร์ตจาก PDF ไม่ใช้ไฟล์นี้ · โหลดเมื่อใช้ครั้งแรกเท่านั้น */
const FH_RANGES = [['1M', '1 เดือน'], ['YTD', 'ต้นปี'], ['1Y', '1 ปี'], ['3Y', '3 ปี'], ['5Y', '5 ปี'], ['ALL', 'ทั้งหมด']];
let FH = null, FHS = null; // FH: ไฟล์ที่โหลดแล้ว · FHS: {p, k, story, file} ของหน้าที่เปิดอยู่
let FHP = null; // กำลังโหลดอยู่ ใช้คำขอเดียวกัน
function fhLoad() { return FH ? Promise.resolve(FH) : FHP ||= fetch('data/nav-history.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => FH = j).finally(() => { FHP = null; }); }
function fhSeries(p) { // [{d, t, v}] เรียงวันที่ · NAV ที่ผู้ใช้กรอกหรือถอดจากใบแจ้งยอดไม่นับ
  const m = new Map(), i = FH ? FH.plans.indexOf(p) : -1;
  for (const n of NAV[p] || []) if (['official', 'auto', 'gpf', 'excel'].includes(n.src)) m.set(n.d, n.v);
  if (i >= 0) for (const [d, ...v] of FH.rows) if (v[i] > 0) m.set(d, v[i]);
  return [...m].map(([d, v]) => ({d, t: d2t(d), v})).sort((a, b) => a.t - b.t);
}
let FHW = ''; // ตารางขอใช้ไฟล์: '' ยังไม่ขอ · 'wait' กำลังโหลด · 'ok' · 'err' ใช้ราคาสิ้นเดือน/ไตรมาสแทน
function fhWant(free) { // เรียกจาก planMetrics และหน้าแรกแบบเร็ว (ฟรีก็เห็น 1/3 ปี) · โหลดเสร็จแล้ววาดหน้าที่เปิดอยู่ใหม่ ยกเว้นตอนผู้ใช้กำลังพิมพ์
  if (FHW || !(free || isPro())) return; FHW = 'wait';
  fhLoad().then(() => 'ok', () => 'err').then(x => { FHW = x; const a = document.activeElement, typing = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName); if (S.tab === 'funds') renderFunds(); else if (typing) return; else if (viewId() === 'retire') renderRetire(); else if (S.tab === 'home' && T.length) drawHomeChart(); else if (S.tab === 'home' && quickGet() && !S.quickEdit) render(); });
}
function fhStart(p, t) { // NAV ล่าสุดที่ประกาศไม่เกินวัน t จากราคารายวัน · ยังไม่มีไฟล์หรือเลยวันสุดท้ายของไฟล์ ใช้ NAV ในแอป
  const n = navAt(p, t), i = FH ? FH.plans.indexOf(p) : -1; if (i < 0) return n;
  FH.t ||= FH.rows.map(r => d2t(r[0])); if (n && n.t > FH.t[FH.t.length - 1]) return n;
  let j = FH.t.length - 1; while (j >= 0 && (FH.t[j] > t || !(FH.rows[j][i + 1] > 0))) j--;
  return j >= 0 ? {d: FH.rows[j][0], t: FH.t[j], v: FH.rows[j][i + 1]} : n;
}
let PD = {}; // จำผลไว้จนกว่ารายการหรือ NAV จะเปลี่ยน
function portDaily() { // มูลค่าพอร์ตทุกวันที่มี NAV = หน่วยที่ถือวันนั้น × ราคาวันนั้นของแต่ละแผน · ยังไม่มีไฟล์ใช้จุดเดิม
  if (!FH || !SERIES.length) return SERIES; if (PD.s === SERIES && PD.f === FH) return PD.out;
  FH.t ||= FH.rows.map(r => d2t(r[0])); const t0 = Math.max(SERIES[0].t, FH.t[0]), t1 = FH.t[FH.t.length - 1], op = S.ledger?.opening, opT = op?.principal ? d2t(op.date) : null;
  const days = [...new Set([...FH.t, ...SERIES.map(s => s.t)])].filter(t => t >= t0 && t <= t1).sort((a, b) => a - b), px = {}, h = {}, mid = []; let i = 0, j = 0, paid = 0;
  for (const p of new Set(T.map(x => x.plan))) { const n = fhStart(p, t0); if (n) px[p] = n.v; }
  for (const t of days) {
    for (; i < FH.t.length && FH.t[i] <= t; i++) if (FH.t[i] >= t0) FH.plans.forEach((p, c) => { if (FH.rows[i][c + 1] > 0) px[p] = FH.rows[i][c + 1]; });
    for (; j < T.length && T[j].t <= t; j++) { const x = T[j]; h[x.plan] = (h[x.plan] || 0) + x.units; if (x.kind === 'contrib') paid += x.amount; }
    let v = 0, miss = false; const plans = []; for (const p in h) if (Math.abs(h[p]) >= 1e-6) { const q = FH.plans.includes(p) ? px[p] : navAt(p, t)?.v; if (!q) { miss = true; continue; } v += r2(h[p] * q); plans.push(p); }
    if (!miss && plans.length) mid.push({t, date: t2d(t), value: r2(v), principal: r2(paid + (opT != null && t >= opT ? op.principal : 0)), plans});
  }
  const out = [...SERIES.filter(s => s.t < t0), ...mid, ...SERIES.filter(s => s.t > t1)]; PD = {s: SERIES, f: FH, out}; return out;
}
const fhDp = step => step >= 1 ? 0 : step >= .1 ? 1 : step >= .01 ? 2 : 3; // ทศนิยมของแกนราคา
function fhFrom(k, last) { const y = +last.d.slice(0, 4); return k === 'YTD' ? d2t(`${y - 1}-12-31`) : last.t - ({'1M': 30, '1Y': 365, '3Y': 1095, '5Y': 1826}[k] || 1e9); }
function fhStats(all, k) { // จุดเริ่ม = NAV ล่าสุดที่ประกาศไม่เกินวันเริ่มช่วง ถ้าแผนตั้งทีหลังเริ่มที่วันแรกที่มี
  if (all.length < 2) return null; const last = all[all.length - 1], from = fhFrom(k, last); let i = 0; while (i < all.length - 2 && all[i + 1].t <= from) i++;
  const pts = all.slice(i), first = pts[0]; let lo = first, hi = first, peak = first, dd = {r: 0};
  for (const n of pts) { if (n.v < lo.v) lo = n; if (n.v > hi.v) hi = n; if (n.v > peak.v) peak = n; const r = n.v / peak.v - 1; if (r < dd.r) dd = {r, a: peak, b: n}; }
  return {pts, first, last, lo, hi, dd, r: last.v / first.v - 1, off: last.v / hi.v - 1, late: k !== 'ALL' && first.t > from + 10};
}
function fhYears(all) { // ผลตอบแทนรายปีปฏิทิน ต้องมี NAV ใกล้สิ้นปีก่อน (ไม่เกิน 10 วัน)
  const out = []; if (!all.length) return out; const at = t => { let r = null; for (const n of all) { if (n.t > t) break; r = n; } return r && t - r.t <= 10 ? r : null; };
  const last = all[all.length - 1], y1 = +last.d.slice(0, 4);
  for (let y = y1; y >= +all[0].d.slice(0, 4); y--) { const a = at(d2t(`${y - 1}-12-31`)), b = y === y1 ? last : at(d2t(`${y}-12-31`)); if (a && b) out.push({y, r: b.v / a.v - 1, part: y === y1}); }
  return out;
}
function sheetFund(p, k) {
  if (!isPro()) return openSheet('แผน' + p, proCard('fund')); // ฟรีเห็นแค่ตารางเปรียบเทียบ
  if (FHS?.p !== p) (window.madUses ||= []).push('fund');
  FHS = {p, k: k || FHS?.k || '1Y', story: false, file: null};
  openSheet('ประวัติราคา', '<div class="stack" id="fhBox"><div class="skel" style="height:40px"></div><div class="skel" style="height:200px"></div></div>');
  fhLoad().catch(e => { console.warn(e); return null; }).then(() => { if ($('#fhBox')) fhRender(); });
}
function fhRender() {
  const box = $('#fhBox'); if (!box) return; const {p, k} = FHS, all = fhSeries(p), s = fhStats(all, k), years = fhYears(all);
  const sel = `<select class="inp" id="fhPlan" aria-label="เลือกแผน">${PLANS.filter(x => NAV[x]).map(x => `<option value="${esc(x)}"${x === p ? ' selected' : ''}>แผน${esc(x)}</option>`).join('')}</select>`;
  const seg = `<div class="seg" role="group" aria-label="ช่วงเวลา">${FH_RANGES.map(([a, l]) => `<button data-fhk="${a}" aria-pressed="${a === k}">${l}</button>`).join('')}</div>`;
  if (!s) { box.innerHTML = sel + seg + '<p class="note">ยังไม่มีข้อมูลราคาของแผนนี้</p>'; return fhBind(box); }
  const cell = (l, n, c) => `<div style="flex:1;min-width:0;border-left:3px solid ${c};padding-left:8px"><div class="note" style="margin:0">${l}</div><div class="mono" style="font-weight:700;font-size:17px;color:${c}">${nf(n.v, 4)}</div><div class="note" style="margin:0">${thd(n.d)}</div></div>`;
  const sw = SW.filter(x => x.t >= s.first.t && [...x.outs, ...x.ins].some(o => o.plan === p));
  box.innerHTML = `${sel}${seg}
    <div class="row" style="gap:8px;align-items:stretch">${cell('ต่ำสุด', s.lo, 'var(--down)')}${cell('สูงสุด', s.hi, 'var(--up)')}${cell('ล่าสุด', s.last, 'var(--accent)')}</div>
    <div id="fhChart"></div>
    <div class="kvs" style="margin:0"><div><span>เทียบต้นช่วง</span><span class="${cls(s.r * 100)}">${pct(s.r)}</span></div><div><span>ต่ำกว่าจุดสูงสุด</span><span class="${cls(s.off * 100)}">${s.off < -0.00005 ? pct(s.off) : 'อยู่ที่จุดสูงสุด'}</span></div></div>
    <p class="note" style="margin:0">${s.dd.r < -0.00005 ? `ช่วงที่ลงหนักที่สุด <b class="down">${pct(s.dd.r)}</b> จาก ${thd(s.dd.a.d)} ถึง ${thd(s.dd.b.d)}<br>` : ''}${s.late ? `แผนนี้มีข้อมูลตั้งแต่ ${thd(s.first.d, true)}<br>` : ''}${sw.length ? '◆ วันที่คุณย้ายเข้าหรือออกแผนนี้<br>' : ''}ราคา ${s.pts.length.toLocaleString('en-US')} วัน (${thd(s.first.d)} – ${thd(s.last.d)}) · ที่มา กบข.</p>
    ${years.length ? `<div><div class="eyebrow" style="margin-bottom:4px">ผลตอบแทนรายปี</div><div class="kvs" style="margin:0">${years.map(y => `<div><span>${y.y}${y.part ? ' ถึงล่าสุด' : ''}</span><span class="${cls(y.r * 100)}">${pct(y.r)}</span></div>`).join('')}</div></div>` : ''}
    ${FH ? '' : '<p class="note" style="margin:0">โหลดราคารายวันไม่ได้ ตอนนี้แสดงเท่าที่มีในเครื่อง</p>'}
    <button class="btn block" id="fhShare">📤 แชร์</button>
    <p class="note" style="margin:0">เทียบจากราคาต่อหน่วยเท่านั้น ไม่ใช่ผลตอบแทนของคุณ · ผลตอบแทนในอดีตไม่รับประกันอนาคต</p>`;
  lineChart($('#fhChart'), {label: `ราคา NAV แผน${p}`, height: 230, padR: 44, yfmt: v => nf(v, fhDp((s.hi.v - s.lo.v) / 5)), markers: sw.map(x => ({t: x.t})),
    series: [{name: p, color: 'var(--accent)', area: true, pts: s.pts.map(n => [n.t, n.v])}, {color: 'var(--down)', pts: [[s.lo.t, s.lo.v]]}, {color: 'var(--up)', pts: [[s.hi.t, s.hi.v]]}],
    tip: (x, vals) => `<b>${thd(t2d(x), true)}</b><br>${nf(vals[0].v, 4)} บาท<br>${pct(vals[0].v / s.first.v - 1)} จากต้นช่วง`});
  fhBind(box);
}
function fhBind(box) {
  $('#fhPlan').addEventListener('change', e => { FHS.p = e.target.value; fhRender(); });
  box.querySelectorAll('[data-fhk]').forEach(b => b.addEventListener('click', () => { FHS.k = b.dataset.fhk; fhRender(); }));
  $('#fhShare')?.addEventListener('click', sheetFundShare);
}
/* ---------- ภาพแชร์ ---------- */
function sheetFundShare() {
  FHS.story = store.get('shareStory', false); FHS.file = null;
  openSheet('แชร์ประวัติราคา', `<div class="stack">
    <div class="seg" role="group" aria-label="ขนาดภาพ"><button data-sz="0">โพสต์ / LINE</button><button data-sz="1">สตอรี่ IG / FB</button></div>
    <canvas id="fhCv" role="img" aria-label="ตัวอย่างภาพแชร์" style="display:block;width:100%;margin:0 auto;border-radius:14px;background:#0B1019"></canvas>
    <p class="note" style="margin:0">ภาพมีแต่ราคาของแผน ไม่มีข้อมูลพอร์ตของคุณ</p>
    <button class="btn block" id="fhGo" disabled>แชร์</button><button class="btn sec block" id="fhSave" disabled>บันทึกรูป</button><button class="btn ghost block" id="fhBack">กลับ</button></div>`, b => {
    const go = () => { const cv = $('#fhCv'); cv.style.aspectRatio = FHS.story ? '9/16' : '4/5'; cv.style.maxWidth = FHS.story ? '240px' : '340px'; b.querySelectorAll('[data-sz]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.sz === '1') === FHS.story)); drawFund().catch(e => { console.warn(e); toast('สร้างภาพไม่สำเร็จ'); }); };
    b.querySelectorAll('[data-sz]').forEach(x => x.addEventListener('click', () => { FHS.story = x.dataset.sz === '1'; store.set('shareStory', FHS.story); go(); }));
    const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(FHS.file); a.download = FHS.file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('บันทึกรูปแล้ว'); };
    $('#fhSave').addEventListener('click', () => FHS.file && save()); $('#fhBack').addEventListener('click', () => sheetFund(FHS.p, FHS.k));
    $('#fhGo').addEventListener('click', async () => { if (!FHS.file) return; if (!navigator.canShare?.({files: [FHS.file]})) return save(); try { await navigator.share(FHS.story ? {files: [FHS.file]} : {files: [FHS.file], text: FHS.text}); } catch (e) { if (e?.name !== 'AbortError') save(); } });
    go();
  });
}
async function drawFund() {
  const c = $('#fhCv'), S0 = FHS, seq = FHS.seq = (FHS.seq || 0) + 1, {p, k} = FHS, s = fhStats(fhSeries(p), k); if (!c || !s) return; FHS.file = null; $('#fhGo').disabled = $('#fhSave').disabled = true;
  const W = 1080, H = FHS.story ? 1920 : 1350, P = 72, DF = '"Bai Jamjuree","IBM Plex Sans Thai",sans-serif', BF = '"IBM Plex Sans Thai",sans-serif';
  try { await Promise.all([`700 60px ${DF}`, `600 48px ${DF}`, `500 34px ${BF}`].map(f => document.fonts.load(f, 'กบข 0123%'))); } catch {}
  const qr = await qrModules(SHARE_URL).catch(() => null), stale = () => !c.isConnected || FHS !== S0 || seq !== FHS.seq; if (stale()) return;
  c.width = W; c.height = H; const g = c.getContext('2d'), UP = '#33C474', DN = '#FF6E6E', AC = '#8DA5FF', IN = '#E7EBF2', MU = '#8F9BB0', w = W - P * 2;
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#16213A'); bg.addColorStop(1, '#0B1019'); g.fillStyle = bg; g.fillRect(0, 0, W, H); if (FHS.story) g.translate(0, (H - 1350) / 2);
  const font = (z, o = {}) => `${o.w || 500} ${z}px ${o.d ? DF : BF}`, txt = (t, x, y, z, col, o = {}) => { g.font = font(z, o); while (o.max && g.measureText(t).width > o.max && z > 18) g.font = font(z -= 2, o); g.fillStyle = col; g.textAlign = o.a || 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
  txt('GPF Journal', P, 104, 36, AC, {w: 700, d: 1}); txt('ประวัติราคา NAV', W - P, 104, 30, MU, {a: 'right'});
  txt('แผน' + p, P, 190, 62, IN, {w: 700, d: 1, max: w}); txt(`${thd(s.first.d, true)} – ${thd(s.last.d, true)}`, P, 246, 34, '#B1BACA');
  const cw = (w - 32) / 3; [['ต่ำสุด', s.lo, DN], ['สูงสุด', s.hi, UP], ['ล่าสุด', s.last, AC]].forEach(([l, n, col], i) => { const x = P + i * (cw + 16); g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.roundRect(x, 282, cw, 166, 16); g.fill(); g.fillStyle = col; g.fillRect(x + 18, 306, 5, 118); txt(l, x + 40, 332, 28, MU); txt(nf(n.v, 4), x + 40, 384, 46, col, {w: 700, d: 1, max: cw - 56}); txt(thd(n.d), x + 40, 424, 26, MU); });
  // กราฟ
  const x0 = P + 78, x1 = W - P, y0 = 510, y1 = 960, pad = (s.hi.v - s.lo.v) * .1 || s.hi.v * .01, a = s.lo.v - pad * 2, b = s.hi.v + pad, t0 = s.first.t, t1 = s.last.t, X = t => x0 + (x1 - x0) * (t - t0) / Math.max(1, t1 - t0), Y = v => y1 - (v - a) / (b - a) * (y1 - y0);
  const tk = niceTicks(a, b, 5), dp = fhDp(tk[1] - tk[0]); g.lineWidth = 1.5; for (const v of tk) { g.strokeStyle = '#263044'; g.beginPath(); g.moveTo(x0, Y(v)); g.lineTo(x1, Y(v)); g.stroke(); txt(nf(v, dp), x0 - 14, Y(v) + 9, 26, MU, {a: 'right'}); }
  let lx = -1e9; for (const t of xTicks(t0, t1)) { const l = xLabel(t, t1 - t0); if (X(t) - lx < 110 || X(t) < x0 + 30 || X(t) > x1 - 30) continue; lx = X(t); txt(l, lx, y1 + 42, 26, MU, {a: 'center'}); }
  const line = () => { g.beginPath(); s.pts.forEach((n, i) => i ? g.lineTo(X(n.t), Y(n.v)) : g.moveTo(X(n.t), Y(n.v))); }, f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, 'rgba(141,165,255,.38)'); f.addColorStop(1, 'rgba(141,165,255,.03)');
  line(); g.lineTo(X(t1), y1); g.lineTo(X(t0), y1); g.closePath(); g.fillStyle = f; g.fill(); line(); g.strokeStyle = AC; g.lineWidth = s.pts.length > 400 ? 3 : 5; g.lineJoin = 'round'; g.stroke();
  for (const [n, col, up] of [[s.lo, DN, 0], [s.hi, UP, 1], [s.last, AC, 1]]) { g.beginPath(); g.arc(X(n.t), Y(n.v), 10, 0, 7); g.fillStyle = '#0B1019'; g.fill(); g.strokeStyle = col; g.lineWidth = 5; g.stroke(); if (n === s.last) continue;
    const l = `${nf(n.v, 2)} · ${thd(n.d)}`; g.font = font(26, {w: 600}); const bw = g.measureText(l).width + 28, bx = Math.max(x0, Math.min(x1 - bw, X(n.t) - bw / 2)), by = up ? Y(n.v) - 62 : Y(n.v) + 20; g.fillStyle = '#0B1019'; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.roundRect(bx, by, bw, 42, 10); g.fill(); g.stroke(); txt(l, bx + 14, by + 30, 26, col, {w: 600}); }
  const col = r => r > .00004 ? UP : r < -.00004 ? DN : IN; g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.roundRect(P, 1024, w, 84, 16); g.fill();
  txt('เทียบต้นช่วง', P + 28, 1077, 30, MU); txt(pct(s.r), P + w / 2 - 28, 1080, 42, col(s.r), {w: 700, d: 1, a: 'right'}); txt('ต่ำกว่าจุดสูงสุด', P + w / 2 + 28, 1077, 30, MU); txt(s.off < -.00005 ? pct(s.off) : '0.00%', W - P - 28, 1080, 42, col(s.off), {w: 700, d: 1, a: 'right'});
  if (qr) { const n = qr.getModuleCount(), z = Math.floor(132 / n), q0 = W - P - n * z - 10, q1 = 1146; g.fillStyle = '#fff'; g.fillRect(q0 - 10, q1 - 10, n * z + 20, n * z + 20); g.fillStyle = '#0B1019'; for (let r = 0; r < n; r++) for (let j = 0; j < n; j++) if (qr.isDark(r, j)) g.fillRect(q0 + j * z, q1 + r * z, z, z); }
  txt('ดูประวัติราคาทุกแผนของ กบข.', P, 1180, 38, IN, {w: 600, d: 1, max: 700}); txt('gpf-journal.mathaday.app', P, 1230, 34, AC); txt('ราคาจาก กบข. · ไม่ใช่แอปทางการ · อดีตไม่รับประกันอนาคต', P, 1310, 25, '#7F8A9D', {max: w});
  const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (stale()) return; FHS.file = new File([blob], 'gpf-nav-history.png', {type: 'image/png'}); FHS.text = `แผน${p} กบข. ${thd(s.first.d)} – ${thd(s.last.d)} ราคา${s.r >= 0 ? 'ขึ้น' : 'ลง'} ${pct(s.r)}\nดูประวัติราคาทุกแผนที่ ${SHARE_URL}`; $('#fhGo').disabled = $('#fhSave').disabled = false;
}

/* ---------- เทียบแผน: กราฟหลายแผน ลากเส้นดูราคาและผลตอบแทนถึงวันนั้น ---------- */
// S.cmpT = วันที่เส้นอยู่ (null = วันล่าสุด) · S.cmpMode = 'pct' เทียบเป็น % จากต้นช่วง หรือ 'nav' ราคาจริง
function cmpSeries() {
  const b = navLastT(), a = {'3M': b - 91, '6M': b - 182, '1Y': b - 365, '3Y': b - 1095, '5Y': b - 1826, ALL: -1e9}[S.fundRange];
  return S.fundSel.map(p => { const all = (FH ? fhSeries(p) : NAV[p] || []).filter(n => n.t <= b), s0 = fhStart(p, a), pts = all.filter(n => n.t >= a);
    if (s0 && s0.t < (pts[0]?.t ?? 1e9)) pts.unshift(s0); if (pts.length < 2) return null;
    return {p, color: slotColor(p), base: pts[0].v, first: pts[0], late: S.fundRange !== 'ALL' && pts[0].t > a + 20, pts: pts.map(n => ({t: Math.max(n.t, a), v: n.v, d: n.d}))}; }).filter(Boolean);
}
function drawFundChart() {
  const box = $('#fCmp'); if (!box) return; for (const k of Object.keys(SLOT)) if (!S.fundSel.includes(k)) delete SLOT[k];
  const L = cmpSeries(), nav = S.cmpMode === 'nav'; if (!L.length) { box.innerHTML = '<p class="note" style="padding:24px 0;text-align:center">แผนที่เลือกไม่มีข้อมูลในช่วงนี้</p>'; return; }
  const W = Math.max(280, box.clientWidth || 340), H = 250, pl = 6, pr = 44, pt = 12, pb = 44, val = (s, v) => nav ? v : (v / s.base - 1) * 100;
  const xs = [...new Set(L.flatMap(s => s.pts.map(n => n.t)))].sort((x, y) => x - y), x0 = xs[0], x1 = xs[xs.length - 1], ys = L.flatMap(s => s.pts.map(n => val(s, n.v)));
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const pad = (y1 - y0) * .07 || 1; y0 -= pad; y1 += pad;
  const X = t => pl + (t - x0) / (x1 - x0) * (W - pl - pr), Y = v => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb), tk = niceTicks(y0, y1, 4), dp = fhDp(tk[1] - tk[0]);
  let g = ''; for (const v of tk) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line-2)"/><text x="${W - pr + 6}" y="${Y(v) + 4}" font-size="10.5" fill="var(--muted)">${nav ? nf(v, dp) : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), dp) + '%'}</text>`;
  for (const t of xTicks(x0, x1)) g += `<text x="${X(t)}" y="${H - pb + 16}" font-size="10.5" fill="var(--muted)" text-anchor="${X(t) < 22 ? 'start' : X(t) > W - pr - 16 ? 'end' : 'middle'}">${esc(xLabel(t, x1 - x0))}</text>`;
  if (!nav && y0 < 0 && y1 > 0) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--muted)" stroke-dasharray="2 3"/>`;
  for (const s of L) g += `<path d="${s.pts.map((n, i) => (i ? 'L' : 'M') + X(n.t).toFixed(1) + ' ' + Y(val(s, n.v)).toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const ty = H - 12;
  box.innerHTML = `<div class="row between" style="gap:8px;margin-bottom:8px"><div><b id="cmpDate" style="font-size:16px"></b><div class="note" id="cmpFrom"></div></div><div class="seg" id="cmpMode" role="group" aria-label="หน่วยของกราฟ" style="flex:none"><button data-m="pct" aria-pressed="${!nav}">% เปลี่ยน</button><button data-m="nav" aria-pressed="${nav}">ราคา</button></div></div>
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:8px">${L.map((s, i) => `<div style="background:var(--surface-2);border-radius:10px;padding:8px 10px;border-bottom:3px solid ${s.color};min-width:0"><div class="note" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sh(s.p))}</div><div class="row between" style="gap:6px;align-items:baseline"><b class="num" id="cmpV${i}" style="font-size:17px"></b><span class="num" id="cmpR${i}" style="font-size:13px"></span></div>${s.late ? `<div class="note" style="font-size:11.5px">เริ่ม ${thd(s.first.d)}</div>` : ''}</div>`).join('')}</div>
  <div class="chart" id="cmpChart" role="slider" tabindex="0" aria-label="เลื่อนดูราคาแต่ละวัน" aria-valuemin="0" aria-valuemax="${xs.length - 1}" style="touch-action:pan-y;cursor:ew-resize;user-select:none;-webkit-user-select:none"><svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true">${g}
    <line x1="${pl + 11}" x2="${W - pr - 11}" y1="${ty}" y2="${ty}" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/><line id="cmpX" y1="${pt}" y2="${ty}" stroke="var(--accent)" stroke-width="1.5"/>${L.map((s, i) => `<circle id="cmpD${i}" r="4.5" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`).join('')}<circle id="cmpK" cy="${ty}" r="10" fill="var(--accent)" stroke="var(--surface)" stroke-width="3"/></svg></div>
  <p class="note" style="margin:2px 0 0">ลากนิ้วบนกราฟเพื่อดูราคาของวันอื่น</p>`;
  $('#cmpFrom').textContent = 'เทียบตั้งแต่ ' + thd(L.reduce((m, s) => s.first.t < m.t ? s.first : m, L[0].first).d);
  const el = $('#cmpChart'), svg = el.querySelector('svg'); let k = xs.length - 1; if (S.cmpT != null) { k = 0; while (k < xs.length - 1 && xs[k + 1] <= S.cmpT) k++; }
  const put = i => { k = Math.max(0, Math.min(xs.length - 1, i)); const t = xs[k], x = X(t); S.cmpT = k === xs.length - 1 ? null : t;
    $('#cmpDate').textContent = thd(t2d(t)); el.setAttribute('aria-valuenow', k); el.setAttribute('aria-valuetext', thd(t2d(t), true)); $('#cmpX').setAttribute('x1', x); $('#cmpX').setAttribute('x2', x); $('#cmpK').setAttribute('cx', Math.max(pl + 11, Math.min(W - pr - 11, x)));
    L.forEach((s, j) => { let n = null; for (const q of s.pts) { if (q.t > t) break; n = q; } const D = $('#cmpD' + j), V = $('#cmpV' + j), G = $('#cmpR' + j); D.setAttribute('visibility', n ? 'visible' : 'hidden');
      if (!n) { V.textContent = '—'; G.textContent = ''; return; } const r = n.v / s.base - 1; D.setAttribute('cx', x); D.setAttribute('cy', Y(val(s, n.v))); V.textContent = nf(n.v, 4); G.textContent = pct(r, 1); G.className = 'num ' + cls(r); }); };
  const at = e => { const r = svg.getBoundingClientRect(), t = x0 + ((e.clientX - r.left) * W / r.width - pl) / (W - pl - pr) * (x1 - x0); let i = 0; while (i < xs.length - 1 && Math.abs(xs[i + 1] - t) <= Math.abs(xs[i] - t)) i++; put(i); };
  el.addEventListener('pointerdown', e => { el.setPointerCapture?.(e.pointerId); at(e); }); el.addEventListener('pointermove', e => { if (e.buttons) at(e); });
  el.addEventListener('keydown', e => { const m = {ArrowLeft: k - 1, ArrowRight: k + 1, PageUp: k + 20, PageDown: k - 20, Home: 0, End: xs.length - 1}[e.key]; if (m != null) { e.preventDefault(); put(m); } });
  $('#cmpMode').addEventListener('click', e => { const m = e.target.closest('[data-m]')?.dataset.m; if (m && m !== (S.cmpMode || 'pct')) { S.cmpMode = m; drawFundChart(); } }); put(k);
}
