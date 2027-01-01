/* GPF Journal — NAV เฉลี่ย, โควตาย้ายแผน, รายงานประจำปี, แจ้งเตือน NAV, ชวนเพื่อน
   โหลดก่อนสคริปต์หลักใน index.html และใช้ตัวแปร/ฟังก์ชันของสคริปต์หลักตอนถูกเรียก (T, SW, SERIES, NAV, valueAt, …) */
'use strict';
const PRO_SOON = () => Date.now() < PRO_START ? '<p class="note" style="margin:0">ใช้ฟรีถึง 31 ธ.ค. 2569 จากนั้นเป็นของสมาชิก Pro</p>' : '';
const accReturn = path => `${PRO_ACC}${path}?return=${encodeURIComponent(location.origin + location.pathname + location.hash)}`;

/* ---------- NAV เฉลี่ยของฉัน (ต้นทุนถัวเฉลี่ยต่อหน่วยของแต่ละแผน) ---------- */
// ซื้อ/ย้ายเข้า = เพิ่มต้นทุนตาม NAV วันนั้น · ย้ายออก = ตัดต้นทุนตามสัดส่วนหน่วย (NAV เฉลี่ยที่เหลือไม่เปลี่ยน)
function avgCost(txns, t) {
  const h = {};
  for (const x of txns) {
    if (x.t > t) break; const o = h[x.plan] ||= {units: 0, cost: 0, approx: false};
    if (x.units >= 0) { o.cost += x.amount > 0 ? x.amount : x.units * (x.nav || 0); o.units += x.units; if (x.kind === 'opening' || x.kind === 'adjust') o.approx = true; }
    else { const left = o.units + x.units; o.cost = o.units > 0 && left > 1e-6 ? o.cost * left / o.units : 0; o.units = Math.max(0, left); }
    if (o.units <= 1e-6) h[x.plan] = {units: 0, cost: 0, approx: false};
  }
  const out = {}; for (const [p, o] of Object.entries(h)) if (o.units > 1e-6 && o.cost > 0) out[p] = {avg: o.cost / o.units, approx: o.approx}; return out;
}
function avgLine(a, nav) {
  if (!a) return ''; const r = nav / a.avg - 1;
  return `<div class="sub">NAV เฉลี่ยของฉัน <span class="mono">${nf(a.avg, 4)}</span>${a.approx ? '*' : ''}</div><div class="r sub ${cls(r * 100)}">${pct(r)} จากทุน</div>`;
}
function avgNote(A) {
  if (!isPro()) return `<div class="row between" style="margin-top:10px;gap:8px"><span class="note" style="margin:0">ตอนนี้แต่ละแผนสูงหรือต่ำกว่าราคาเฉลี่ยที่คุณซื้อ</span><a class="link" href="${accReturn('/pricing')}" style="white-space:nowrap">ดูด้วย Pro</a></div>`;
  return `<p class="note" style="margin:10px 0 0">NAV เฉลี่ย = ราคาเฉลี่ยต่อหน่วยที่คุณซื้อหรือย้ายเข้าแผนนั้น${Object.values(A).some(a => a.approx) ? ' · * รวมยอดยกมาหรือการปรับหน่วย จึงเป็นค่าประมาณ' : ''}</p>${PRO_SOON()}`;
}

/* ---------- โควตาย้ายแผน 12 ครั้ง/ปี ---------- */
const SWITCH_MAX = 12;
const switchesIn = y => SW.filter(s => s.date.startsWith(String(y)));
function quotaCard() {
  const y = curYearBE(), used = switchesIn(y), n = used.length, left = Math.max(0, SWITCH_MAX - n);
  return `<div class="sec-h"><h2>โควตาย้ายแผนปี ${y}</h2><span class="note">เหลือ ${left} ครั้ง</span></div>
  <div class="card" id="quotaCard"><div class="row between"><b>ย้ายไปแล้ว ${n} จาก ${SWITCH_MAX} ครั้ง</b>${n ? `<span class="note">ล่าสุด ${thd(used[n - 1].date)}</span>` : ''}</div>
    <div style="display:flex;gap:4px;margin:10px 0 8px" role="img" aria-label="ใช้ไป ${n} จาก ${SWITCH_MAX} ครั้ง">${Array.from({length: SWITCH_MAX}, (_, i) => `<span style="flex:1;height:8px;border-radius:4px;background:${i < n ? (left <= 2 ? 'var(--down)' : 'var(--accent)') : 'var(--line)'}"></span>`).join('')}</div>
    <p class="note" style="margin:0">ยื่นย้ายแผนเมื่อไรก็ได้ ปีละ ${SWITCH_MAX} ครั้ง แต่ต้องรอ 1–2 สัปดาห์จึงมีผล แอปนับจากวันที่มีผลตามรายการที่นำเข้าหรือบันทึกไว้ คำขอที่รออยู่จึงยังไม่นับ ยอดจริงดูที่แอป My GPF</p></div>`;
}

/* ---------- รายงานประจำปี 1 หน้า ---------- */
const reportYears = () => yearRows().filter(r => r.r != null).map(r => r.y).reverse();
function reportData(y) {
  const row = yearRows().find(r => r.y === y); if (!row) return null;
  const sum = k => r2(row.det.reduce((a, d) => a + (+d[k] || 0), 0)), end = row.endP.t, v = valueAt(end);
  const mine = r2(sum('saving') + sum('extra')), gov = r2(sum('match') + sum('comp') + sum('initial'));
  const sw = switchesIn(y).filter(s => s.t <= end).map(s => { const nx = SW.find(x => x.t > s.t), e = nx && nx.t < end ? nx.t : end; return {date: s.date, until: t2d(e), from: s.outs.map(o => sh(o.plan)), to: s.ins.map(o => sh(o.plan)), ...switchEffect(s, e)}; });
  let tax = null; if (y === TAX_YEAR) { const P = tpGet(), I = tpIncome(P), g = tpGpf(P, I); tax = I.inc > 0 && g.amt > 0 ? {save: r2(Math.max(0, tpCalc(P, 0).tax - tpCalc(P).tax)), gpf: g.amt} : {need: true}; }
  return {...row, mine, gov, hasDet: row.det.length > 0, sw, swNet: r2(sw.reduce((a, s) => a + s.diff, 0)), tax, months: monthRows().filter(m => m.y === y), full: +row.endP.date.slice(5, 7) === 12 && (y < curYearBE() || +row.endP.date.slice(8) >= 28),
    mix: Object.entries(v.parts).map(([p, o]) => ({p, w: o.value / (v.value || 1)})).sort((a, b) => b.w - a.w)};
}
let RPT = null; // {y, money, file}
async function drawReport() {
  const c = $('#rptCv'), R0 = RPT; if (!c) return; const d = reportData(RPT.y); if (!d) return; RPT.file = null; const seq = RPT.seq = (RPT.seq || 0) + 1;
  const W = 1240, H = 1754, P = 90, w = W - P * 2, DF = '"Chakra Petch","IBM Plex Sans Thai",sans-serif', BF = '"IBM Plex Sans Thai","Noto Sans Thai",sans-serif', INK = '#1B1240', MUT = '#6B609C', UP = '#12813F', DN = '#C4302B', AC = '#5B21B6';
  try { await Promise.all([`700 96px ${DF}`, `600 30px ${BF}`, `500 28px ${BF}`].map(f => document.fonts.load(f, 'กบข 0123%'))); } catch {}
  const qr = await qrModules(SHARE_URL).catch(() => null); if (!c.isConnected || RPT !== R0 || seq !== RPT.seq) return;
  c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const txt = (t, x, y, size, color = INK, o = {}) => { let z = size; const font = () => { g.font = `${o.w || 500} ${z}px ${o.d ? DF : BF}`; }; font(); while (o.max && g.measureText(t).width > o.max && z > 16) { z -= 1; font(); } g.fillStyle = color; g.textAlign = o.a || 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
  const hide = !RPT.money, baht = (x, s) => hide ? '••••••' : `${s ? (x >= 0 ? '+' : '−') : x < 0 ? '−' : ''}${nf(Math.abs(x), 0)} บาท`, col = x => x >= 0 ? UP : DN;
  const box = (x, y, bw, bh) => { g.fillStyle = '#F6F3FE'; g.beginPath(); g.roundRect ? g.roundRect(x, y, bw, bh, 18) : g.rect(x, y, bw, bh); g.fill(); };
  g.fillStyle = AC; g.fillRect(0, 0, W, 14);
  txt('GPF Journal', P, 92, 34, AC, {w: 700, d: 1}); txt(`ข้อมูลถึง ${thd(d.endP.date, true)}`, W - P, 92, 28, MUT, {a: 'right'});
  txt(`รายงานพอร์ต กบข. ประจำปี ${d.y}`, P, 168, 54, INK, {w: 700, d: 1, max: w});
  txt(d.gain >= 0 ? 'กำไรจากการลงทุนปีนี้' : 'ขาดทุนจากการลงทุนปีนี้', P, 234, 30, MUT);
  txt(pct(d.r), P - 4, 340, 104, col(d.gain), {w: 700, d: 1, max: 520}); if (!hide) txt(baht(d.gain, 1), W - P, 336, 58, col(d.gain), {w: 700, d: 1, a: 'right', max: 520});
  // ต้นปี → ปลายปี
  const cw = (w - 48) / 4; [['ยอดต้นปี', baht(d.startV), INK], ['นำส่งปีนี้', baht(d.C), INK], ['กำไร/ขาดทุน', hide ? pct(d.r) : baht(d.gain, 1), col(d.gain)], [d.full ? 'ยอดปลายปี' : 'ยอดล่าสุด', baht(d.endV), INK]].forEach(([k, v, cc], i) => { const x = P + i * (cw + 16); box(x, 380, cw, 112); txt(k, x + 20, 422, 25, MUT); txt(v, x + 20, 466, 32, cc, {w: 600, max: cw - 36}); });
  // รายเดือน
  txt('ผลตอบแทนรายเดือน', P, 556, 32, INK, {w: 600}); const ms = d.months.filter(m => m.r != null), hi = Math.max(.001, ...ms.map(m => m.r)), lo = Math.min(0, ...ms.map(m => m.r)), top = 616, bh = lo < 0 ? 170 : 196, Y = r => top + (hi - r) / (hi - lo) * bh, st = w / 12;
  ms.forEach(m => { const x = P + st * (m.m + .5), a = Y(Math.max(0, m.r)), b = Y(Math.min(0, m.r)); g.fillStyle = m.r >= 0 ? '#2BA866' : '#E05A54'; g.fillRect(x - 26, a, 52, Math.max(3, b - a)); txt(`${m.r >= 0 ? '+' : '−'}${nf(Math.abs(m.r * 100), 1)}`, x, m.r >= 0 ? a - 10 : b + 27, 23, col(m.r), {a: 'center', w: 600}); });
  MTH.forEach((m, i) => txt(m, P + st * (i + .5), 856, 24, MUT, {a: 'center'})); g.fillStyle = '#B9AEE0'; g.fillRect(P, Y(0) - 1, w, 2);
  // รัฐเติม + ภาษี
  const hw = (w - 24) / 2, x2 = P + hw + 24; box(P, 894, hw, 196); box(x2, 894, hw, 196);
  txt('เงินที่รัฐเติมให้ปีนี้', P + 26, 942, 28, MUT);
  if (d.hasDet) { const k = d.mine > 0 ? nf(d.gov / d.mine, 2) : null; txt(hide ? (k ? `${k} เท่าของที่ส่งเอง` : '—') : baht(d.gov), P + 26, 1002, 46, AC, {w: 700, d: 1, max: hw - 52}); txt(hide ? 'เงินสมทบและเงินชดเชยจากรัฐ' : `คุณส่งเอง ${baht(d.mine)}${k ? ` · ทุก 1 บาท รัฐเติม ${k}` : ''}`, P + 26, 1054, 25, INK, {max: hw - 52}); }
  else { txt('ยังไม่มีข้อมูล', P + 26, 1002, 36, MUT, {w: 600}); txt('นำเข้าไฟล์ "ตามประเภทเงิน" ของปีนี้ก่อน', P + 26, 1054, 25, MUT, {max: hw - 52}); }
  txt('ภาษีที่ประหยัดได้จาก กบข. (ประมาณ)', x2 + 26, 942, 28, MUT, {max: hw - 52});
  if (d.tax?.save != null) { txt(baht(d.tax.save), x2 + 26, 1002, 46, AC, {w: 700, d: 1, max: hw - 52}); txt(hide ? 'คิดจากเงินที่คุณส่งเองทั้งปี' : `จากเงินที่ส่งเองทั้งปี ${baht(d.tax.gpf)}`, x2 + 26, 1054, 25, INK, {max: hw - 52}); }
  else { txt(d.tax ? 'ยังไม่ได้กรอกเงินได้' : 'ไม่มีข้อมูลปีนี้', x2 + 26, 1002, 36, MUT, {w: 600}); txt(d.tax ? 'กรอกในเมนูวางแผน → ภาษี' : `แอปมีกติกาภาษีเฉพาะปี ${TAX_YEAR}`, x2 + 26, 1054, 25, MUT, {max: hw - 52}); }
  // ย้ายแผน
  txt('ผลการย้ายแผนในปีนี้', P, 1152, 32, INK, {w: 600}); txt(`ย้าย ${d.sw.length} จาก ${SWITCH_MAX} ครั้ง`, W - P, 1152, 27, MUT, {a: 'right'}); let y = 1200;
  if (!d.sw.length) txt('ปีนี้ไม่ได้ย้ายแผน', P, y, 28, MUT);
  else {
    for (const s of d.sw.slice(-3)) { txt(thd(s.date), P, y, 27, MUT); txt(`${s.from.slice(0, 2).join(' + ')}${s.from.length > 2 ? ` + อีก ${s.from.length - 2}` : ''} → ${s.to.slice(0, 2).join(' + ')}${s.to.length > 2 ? ` + อีก ${s.to.length - 2} แผน` : ''}`, P + 150, y, 27, INK, {max: w - 450}); txt(hide ? pct(s.oldV > 0 ? s.diff / s.oldV : 0) : baht(s.diff, 1), W - P, y, 29, col(s.diff), {a: 'right', w: 600}); y += 44; }
    txt(`${d.sw.length > 3 ? `แสดง 3 ครั้งล่าสุด จาก ${d.sw.length} ครั้ง · ` : ''}เทียบกับถ้าอยู่แผนเดิม จนถึงย้ายครั้งถัดไปหรือสิ้นงวด`, P, y, 23, MUT, {max: w - 320}); if (d.sw.length > 1 && !hide) txt(`รวม ${baht(d.swNet, 1)}`, W - P, y, 29, col(d.swNet), {a: 'right', w: 700}); }
  // แผนที่ถือ
  txt(d.full ? 'แผนที่ถือตอนสิ้นปี' : 'แผนที่ถือล่าสุด', P, 1426, 32, INK, {w: 600}); const CL = ['#3987E5', '#D95926', '#199E70', '#C98500'], show = d.mix.slice(0, d.mix.length > 4 ? 3 : 4); if (d.mix.length > 4) show.push({n: d.mix.length - 3, w: d.mix.slice(3).reduce((a, x) => a + x.w, 0)});
  let x = P; show.forEach((o, i) => { g.fillStyle = CL[i]; g.fillRect(x, 1448, Math.max(2, w * o.w - (i < show.length - 1 ? 4 : 0)), 18); x += w * o.w; });
  show.forEach((o, i) => { const cx = P + (i % 2) * (hw + 24), cy = 1508 + Math.floor(i / 2) * 42; g.fillStyle = CL[i]; g.beginPath(); g.arc(cx + 9, cy - 9, 9, 0, 7); g.fill(); txt(o.p ? 'แผน' + o.p : `อีก ${o.n} แผน`, cx + 30, cy, 27, INK, {max: hw - 130}); txt(`${Math.round(o.w * 100)}%`, cx + hw - 10, cy, 27, INK, {a: 'right', w: 600}); });
  g.fillStyle = '#D9D1F3'; g.fillRect(P, 1586, w, 2);
  if (qr) { const n = qr.getModuleCount(), cell = Math.floor(116 / n), q0 = W - P - n * cell, q1 = 1608; g.fillStyle = INK; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(q0 + k * cell, q1 + r * cell, cell, cell); }
  txt('ทำรายงานพอร์ต กบข. ของคุณเองที่ gpf-journal.mathaday.app', P, 1636, 27, AC, {w: 600, max: w - 160});
  txt('ผลตอบแทนคิดแบบ Modified Dietz จากใบแจ้งยอดและ NAV ที่ กบข. ประกาศ ภาษีเป็นค่าประมาณ', P, 1678, 22, MUT, {max: w - 160}); txt('ไม่ใช่เอกสารทางการของ กบข. ใช้ยื่นภาษีไม่ได้ · ผลตอบแทนในอดีตไม่รับประกันอนาคต', P, 1710, 22, MUT, {max: w - 160});
  const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (RPT !== R0 || seq !== RPT.seq) return;
  RPT.file = new File([blob], `gpf-report-${d.y}.png`, {type: 'image/png'}); for (const id of ['rptGo', 'rptPrint']) { const b = $('#' + id); if (b) b.disabled = false; }
}
function sheetReport(y) {
  if (!document.querySelector('.chip[data-act="report"]')) (window.madUses ||= []).push('report'); // เปลี่ยนปีในหน้าต่างเดิมไม่นับซ้ำ
  const ys = reportYears(); if (!ys.length) return toast('ยังไม่มีข้อมูลรายปี'); y = ys.includes(+y) ? +y : ys[0]; const d = reportData(y);
  const chips = `<div class="chips">${ys.map(k => `<button class="chip" data-act="report" data-y="${k}" aria-pressed="${k === y}">${k}</button>`).join('')}</div>`;
  if (!isPro()) return openSheet('รายงานประจำปี', `<div class="stack">${chips}<div class="card"><div class="eyebrow">${d.gain >= 0 ? 'กำไร' : 'ขาดทุน'}ปี ${y}</div><div class="${cls(d.gain)}" style="font-family:var(--f-display);font-weight:700;font-size:26px">${money(d.gain, 2, true)} · ${pct(d.r)}</div><p class="note" style="margin:4px 0 0">ข้อมูลถึง ${thd(d.endP.date, true)}</p></div>${proCard('report')}</div>`);
  RPT = {y, money: !HIDE && store.get('rptMoney', true), file: null};
  openSheet('รายงานประจำปี', `<div class="stack">${chips}
    ${d.full ? '' : `<div class="banner info"><span>ข้อมูลปี ${y} ถึงแค่ ${thd(d.endP.date)} ตัวเลขจะครบเมื่อ NAV และ PDF ถึงสิ้นปี</span></div>`}
    ${d.tax?.need ? `<div class="banner info"><span>อยากเห็นภาษีที่ประหยัดได้ กรอกเงินได้ในเมนูภาษีก่อน</span><button class="btn ghost" data-act="rpttax" style="margin-left:auto;padding:0 4px;white-space:nowrap">ไปกรอก</button></div>` : ''}
    <canvas id="rptCv" role="img" aria-label="รายงานประจำปี ${y}" style="display:block;width:100%;aspect-ratio:1240/1754;border-radius:8px;background:#fff;box-shadow:var(--shadow)"></canvas>
    <label class="row" style="gap:8px"><input type="checkbox" id="rptMo"${RPT.money ? ' checked' : ''}> แสดงจำนวนเงิน (บาท)</label>
    <p class="note" style="margin:0">ไม่มีชื่อหรือเลขสมาชิก ถ้าจะส่งให้คนอื่น เอาติ๊กออกเพื่อให้เหลือแค่ %</p>${PRO_SOON()}
    <button class="btn block" id="rptGo" disabled>📤 แชร์ / บันทึกรูป</button><button class="btn sec block" id="rptPrint" disabled>พิมพ์ / บันทึกเป็น PDF</button></div>`, () => {
    const go = () => drawReport().catch(e => { console.warn(e); toast('สร้างรายงานไม่สำเร็จ'); });
    $('#rptMo').addEventListener('change', e => { RPT.money = e.target.checked; store.set('rptMoney', RPT.money); go(); });
    const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(RPT.file); a.download = RPT.file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('บันทึกรูปแล้ว'); };
    $('#rptGo').addEventListener('click', async () => { if (!RPT.file) return; if (!ENV.mobile || !navigator.canShare?.({files: [RPT.file]})) return save(); try { await navigator.share({files: [RPT.file]}); } catch (e) { if (e?.name !== 'AbortError') save(); } });
    $('#rptPrint').addEventListener('click', async () => { if (!RPT.file) return; let el = $('#printPage'); if (!el) { el = document.createElement('div'); el.id = 'printPage'; document.body.appendChild(el); } const u = URL.createObjectURL(RPT.file); el.innerHTML = `<img src="${u}" alt="">`; try { await el.firstChild.decode(); } catch {} window.print(); setTimeout(() => { URL.revokeObjectURL(u); }, 60000); });
    go();
  });
}
// การ์ดหน้าแรก: ม.ค.–มี.ค. ชวนดูรายงานของปีที่แล้ว
function reportCard() {
  const now = todayD(), m = +now.slice(5, 7), y = +now.slice(0, 4) - 1; if (m > 3 || store.get('rptDismiss', 0) === y || !reportYears().includes(y)) return '';
  const miss = !(S.ledger?.txns || []).some(x => x.date.startsWith(`${y}-12`));
  return `<div class="card stack" id="rptCard" style="margin-top:8px;border:1.5px solid var(--accent)"><div><b>📄 รายงานพอร์ตปี ${y} ของคุณพร้อมแล้ว</b><br><span class="note">กำไร เงินที่รัฐเติม ผลการย้ายแผน และภาษีที่ประหยัด ในหน้าเดียว${miss ? ` · นำเข้า PDF ปี ${y} ก่อนเพื่อให้ตัวเลขครบ` : ''}</span></div>
    <div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn" data-act="report" data-y="${y}">ดูรายงาน</button>${miss ? '<button class="btn sec" data-act="import">นำเข้า PDF</button>' : ''}<button class="btn ghost" data-act="rpthide" data-y="${y}">ซ่อน</button></div></div>`;
}

/* ---------- แจ้งเตือน NAV (Pro ทั้งหมด · คนใช้ฟรีเห็นตัวอย่างจากพอร์ตตัวเอง) ---------- */
// เซิร์ฟเวอร์เก็บแค่ที่อยู่สำหรับส่งสัญญาณ "มี NAV ใหม่" ไม่รู้ว่าเป็นใครหรือมีเงินเท่าไร
// หน่วยและแผนอยู่ใน Cache ของเครื่องนี้ ให้ sw.js คำนวณข้อความเอง (push-calc.js)
const accApi = () => /^(localhost|127\.)/.test(location.hostname) ? store.get('devAcc', PRO_ACC) : PRO_ACC;
const DROPS = [3, 5, 10, 15];
const Push = {
  key: undefined,
  can: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && 'caches' in window,
  on: () => store.get('push', null)?.on === true,
  cfg: () => ({money: true, drop: 5, ...(store.get('push', null) || {})}),
  async ready() { // เซิร์ฟเวอร์ตั้งค่าคีย์แล้วหรือยัง ถ้ายังจะไม่แสดงเมนูนี้
    if (this.key !== undefined) return this.key;
    try { const r = await fetch(accApi() + '/api/push/key'); this.key = r.ok ? (await r.json()).key || null : null; } catch { return null; } return this.key; },
  holdings() { const q = quickGet(); if (q) return Object.fromEntries(q.parts.map(x => [x.plan, x.units])); return T.length ? holdingsAt(1e9) : {}; },
  async snap() { // เขียนข้อมูลล่าสุดให้ sw.js อ่าน โดยคงสถานะที่ sw.js จำไว้ (แจ้งถึงวันไหน เตือนแผนไหนแล้ว)
    if (!this.on() || !('caches' in window) || !NAVDATES.length) return;
    const c = await caches.open('gpfj-push'), hit = await c.match('/push-snap'), old = hit ? await hit.json().catch(() => ({})) : {}, f = this.cfg(), units = this.holdings(), end = navLastT(), peaks = {};
    for (const p of Object.keys(units)) for (const n of NAV[p] || []) if (n.t >= end - DROP_DAYS && n.t <= end && (!peaks[p] || n.v > peaks[p].v)) peaks[p] = {v: n.v, d: n.d};
    const s = {units, names: Object.fromEntries(Object.keys(units).map(p => [p, sh(p)])), peaks, money: f.money && !HIDE, drop: +f.drop || 0, until: Math.max(PRO_START, store.get('pro', null)?.expires || 0), notified: old.notified || NAVDATES[NAVDATES.length - 1], alerted: old.drop === +f.drop ? old.alerted || {} : {}};
    await c.put('/push-snap', new Response(JSON.stringify(s), {headers: {'Content-Type': 'application/json'}})); },
  async post(path, body) { const r = await fetch(accApi() + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'HTTP ' + r.status); },
  async enable() {
    if (await Notification.requestPermission() !== 'granted') throw new Error('ยังไม่ได้อนุญาตการแจ้งเตือน เปิดได้ในการตั้งค่าของเครื่อง');
    const key = await this.ready(); if (!key) throw new Error('ระบบแจ้งเตือนยังไม่พร้อม ลองใหม่ภายหลัง');
    const reg = await navigator.serviceWorker.ready, raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription(); const cur = sub?.options?.applicationServerKey;
    if (sub && cur && String(new Uint8Array(cur)) !== String(raw)) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: raw});
    await this.post('/api/push/on', {endpoint: sub.endpoint}); store.set('push', {...this.cfg(), on: true, at: Date.now()}); await this.snap(); },
  async disable() {
    store.set('push', {...this.cfg(), on: false}); try { await caches.delete('gpfj-push'); } catch {}
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) { await this.post('/api/push/off', {endpoint: sub.endpoint}).catch(() => {}); await sub.unsubscribe(); } },
  async renew() { // สัปดาห์ละครั้ง: ยืนยันที่อยู่ล่าสุดกับเซิร์ฟเวอร์ (เบราว์เซอร์เปลี่ยนที่อยู่เองได้) · ต่ออายุ Pro แล้ว: เปิดให้ใหม่เอง
    if (!isPro() || !this.on() || !this.can() || Notification.permission !== 'granted') return; try { if (Date.now() - (this.cfg().at || 0) < 7 * 864e5 && await (await navigator.serviceWorker.ready).pushManager.getSubscription()) return; await this.enable(); } catch (e) { console.warn(e); } },
};
function sheetPush() {
  (window.madUses ||= []).push('push');
  const f = Push.cfg(), ios = ENV.ios && !ENV.standalone(), units = Push.holdings(), ex = Object.keys(units).length ? pushMessage(S.navFile || {}, {units, money: f.money && !HIDE, drop: 0}, Date.now()) : null;
  const demo = ex ? `<div class="card" style="background:var(--surface-2)"><div class="eyebrow">ตัวอย่างจากพอร์ตของคุณ</div><b>${esc(ex.title)}</b><div class="note" style="white-space:pre-line">${esc(ex.body)}</div></div>` : '<div class="banner info"><span>ใส่ยอดและแผนในหน้าแรกก่อน แจ้งเตือนจึงจะบอกกำไรขาดทุนได้</span></div>';
  if (!isPro()) return openSheet('แจ้งเตือน NAV', `<div class="stack">${demo}${ios ? '<p class="note" style="margin:0">iPhone และ iPad ต้องใช้ iOS 16.4 ขึ้นไป และติดตั้งแอปลงหน้าจอโฮมก่อน จึงจะรับแจ้งเตือนได้</p>' : Push.can() ? '' : '<p class="note" style="margin:0">เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน ต้องเปิดด้วย Chrome หรือติดตั้งแอปลงหน้าจอก่อน</p>'}${proCard('push')}</div>`);
  if (ios || !Push.can()) return openSheet('แจ้งเตือน NAV', `<div class="stack"><p style="margin:0">${ios ? 'iPhone และ iPad ต้องติดตั้ง GPF Journal ลงหน้าจอโฮมก่อน (iOS 16.4 ขึ้นไป) แล้วเปิดแอปจากไอคอนบนหน้าจอ จึงจะเปิดแจ้งเตือนได้' : 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน ลองเปิดด้วย Chrome หรือติดตั้งแอปลงหน้าจอ'}</p>${ios ? '<p class="note" style="margin:0">ข้อมูลใน Safari อาจไม่ตามไปในแอปที่ติดตั้ง ให้กดสำรองข้อมูลในตั้งค่าก่อน แล้วกู้คืนในแอป</p>' : ''}<button class="btn block" data-act="guide" data-gtab="install">📲 ดูวิธีติดตั้ง</button></div>`);
  openSheet('แจ้งเตือน NAV', `<div class="stack">
    <p style="margin:0">เมื่อ กบข. ประกาศ NAV ใหม่ แอปจะแจ้งว่าพอร์ตได้หรือเสียเท่าไร</p>
    ${demo}
    <label class="row" style="gap:8px"><input type="checkbox" id="puMo"${f.money ? ' checked' : ''}> แสดงจำนวนเงินในแจ้งเตือน (เห็นบนหน้าจอล็อก)</label>
    <div class="field"><label for="puDrop">เตือนเมื่อแผนที่ถือลงจากจุดสูงสุดใน ${DROP_DAYS} วัน</label><select class="inp" id="puDrop"><option value="0">ไม่เตือน</option>${DROPS.map(x => `<option value="${x}"${+f.drop === x ? ' selected' : ''}>ตั้งแต่ ${x}%</option>`).join('')}</select></div>${PRO_SOON()}
    <button class="btn ${Push.on() ? 'sec' : ''} block" id="puGo">${Push.on() ? 'ปิดแจ้งเตือน' : '🔔 เปิดแจ้งเตือน'}</button>
    <p class="note" style="margin:0">ยอดเงินและแผนของคุณไม่ถูกส่งออกจากเครื่อง เซิร์ฟเวอร์ส่งแค่สัญญาณว่ามี NAV ใหม่ แล้วเครื่องคุณคำนวณเอง · กบข. มักประกาศ NAV ช้ากว่าวันจริง 2–5 วัน</p></div>`, () => {
    const keep = () => { store.set('push', {...Push.cfg(), money: $('#puMo').checked, drop: +$('#puDrop').value}); Push.snap().catch(console.warn); };
    $('#puMo').addEventListener('change', () => { keep(); sheetPush(); }); $('#puDrop').addEventListener('change', keep);
    $('#puGo').addEventListener('click', async e => { const bt = e.currentTarget, on = Push.on(); bt.disabled = true; try { keep(); if (on) await Push.disable(); else await Push.enable(); toast(on ? 'ปิดแจ้งเตือนแล้ว' : 'เปิดแจ้งเตือนแล้ว'); closeSheet(); render(); } catch (err) { bt.disabled = false; toast(String(err.message || err)); } });
  });
}
function pushCard() { // หน้าแรก: ชวนเปิด ซ่อนได้
  if (!SA || !Push.key || Push.on() || store.get('pushHide', false) || (typeof Notification !== 'undefined' && Notification.permission === 'denied') || (!Push.can() && !ENV.ios)) return '';
  return `<div class="banner info" id="pushCard" style="margin-top:8px"><span>🔔 ให้แอปแจ้งเมื่อ NAV ออก ว่าพอร์ตได้หรือเสียกี่บาท</span><span style="margin-left:auto;white-space:nowrap"><button class="btn ghost" data-act="push" style="padding:0 4px">${isPro() ? 'เปิด' : 'ดูตัวอย่าง (Pro)'}</button> <button class="btn ghost" data-act="pushhide" style="padding:0 4px">ซ่อน</button></span></div>`;
}

/* ---------- ชวนเพื่อน: เพื่อนนำเข้าข้อมูลสำเร็จ ได้ Pro เพิ่มทั้งคู่ 30 วัน ---------- */
const Ref = {
  async call(path, body) { const r = await fetch(accApi() + path, {credentials: 'include', ...(body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {})}); const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'HTTP ' + r.status); e.status = r.status; throw e; } return j; },
  catch() { // เปิดจากลิงก์ชวน ?ref=รหัส: จำไว้ในเครื่องจนนำเข้าข้อมูลเสร็จ
    const q = new URLSearchParams(location.search), c = q.get('ref'); if (!c) return; if (/^[A-Z2-9]{7}$/.test(c) && !S.ledger?.txns?.length && !store.get('refDone', false)) store.set('refFrom', c);
    q.delete('ref'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch {} },
  async claim() { // เรียกเองหลังนำเข้า และหลังกลับมาจากหน้าเข้าสู่ระบบ
    const code = store.get('refFrom', null); if (!code || !S.ledger?.txns?.length || this.busy) return; this.busy = true;
    try { const j = await this.call('/api/ref/gpf/claim', {code}); store.set('refFrom', null); store.set('refDone', true); toast(`ได้ Pro ฟรี ${j.days} วันแล้ว`); await proRefresh(); }
    catch (e) { if (e.status === 401) this.needSignIn = true; else if (e.status === 409 || e.status === 404) { store.set('refFrom', null); if (e.status === 409) store.set('refDone', true); toast(e.message); } }
    finally { this.busy = false; render(); } },
};
function refCard() {
  if (!SA || !store.get('refFrom', null)) return '';
  if (!S.ledger?.txns?.length) return '<div class="banner info" style="margin-top:8px"><span>🎁 เพื่อนชวนคุณมา นำเข้า PDF จาก My GPF แล้วเข้าสู่ระบบ ได้ Pro ฟรี 30 วันทั้งคู่</span></div>';
  return Ref.needSignIn ? `<div class="card stack" style="margin-top:8px;border:1.5px solid var(--accent)"><b>🎁 รับ Pro ฟรี 30 วัน</b><p class="note" style="margin:0">นำเข้าข้อมูลแล้ว เหลือเข้าสู่ระบบด้วย Google เพื่อรับสิทธิ์ เพื่อนที่ชวนก็ได้ 30 วันด้วย ข้อมูลพอร์ตไม่ถูกส่งออกจากเครื่อง</p><a class="btn block" href="${accReturn('/')}">เข้าสู่ระบบรับสิทธิ์</a></div>` : '';
}
async function sheetRef() {
  (window.madUses ||= []).push('ref');
  openSheet('ชวนเพื่อน', '<p class="note" id="refLoad">กำลังโหลด…</p>'); let j, err; try { j = await Ref.call('/api/ref/gpf'); } catch (e) { err = e; } if (!$('#refLoad')) return; const b = $('#sheetBody');
  const how = '<ol class="guide" style="margin:0"><li>ส่งลิงก์ของคุณให้เพื่อนที่เป็นสมาชิก กบข.</li><li>เพื่อนเปิดลิงก์ นำเข้า PDF จาก My GPF แล้วเข้าสู่ระบบด้วย Google</li><li>ได้ Pro เพิ่มคนละ 30 วันทันที</li></ol>';
  const rules = '<p class="note" style="margin:0">นับเฉพาะเพื่อนที่สร้างบัญชี Math a Day มาไม่เกิน 14 วัน คนละครั้ง · คนชวนได้สิทธิ์สูงสุด 12 คนต่อปี · สิทธิ์ที่ได้ก่อน 1 ม.ค. 2570 เริ่มนับวันที่ 1 ม.ค. · แลกเป็นเงินไม่ได้</p>';
  if (!j) { b.innerHTML = `<div class="stack">${how}${err?.status === 401 ? `<a class="btn block" href="${accReturn('/')}">เข้าสู่ระบบเพื่อรับลิงก์ชวน</a>` : '<div class="banner"><span>โหลดลิงก์ไม่ได้ ลองใหม่ภายหลัง</span></div>'}${rules}</div>`; return; }
  const url = `${SHARE_URL}/?ref=${j.code}`, text = `ดูพอร์ต กบข. ของตัวเองว่ากำไรจริงเท่าไร นำเข้าข้อมูลแล้วได้ Pro ฟรี 30 วัน\n${url}`;
  b.innerHTML = `<div class="stack">${how}<input class="inp mono" id="refUrl" readonly value="${esc(url)}" aria-label="ลิงก์ชวนเพื่อน"><button class="btn block" id="refGo">📤 ส่งลิงก์ชวนเพื่อน</button><button class="btn sec block" id="refCopy">คัดลอกลิงก์</button>
    <div class="kvs"><div><span>เพื่อนที่มาแล้ว</span><span>${j.friends} คน</span></div><div><span>ได้ Pro เพิ่ม</span><span>${j.days} วัน</span></div></div>${rules}</div>`;
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('คัดลอกลิงก์แล้ว'); } catch { $('#refUrl').select(); toast('กดค้างที่ลิงก์เพื่อคัดลอก'); } };
  $('#refCopy').addEventListener('click', copy); $('#refGo').addEventListener('click', async () => { if (!navigator.share) return copy(); try { await navigator.share({text}); } catch (e) { if (e?.name !== 'AbortError') copy(); } });
}
// เรียกจาก initDb หลังโหลด NAV แล้ว
async function extrasBoot() { Push.renew(); Push.snap().catch(console.warn); Ref.claim(); if (await Push.ready()) render(); }
