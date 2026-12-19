/* ข้อความแจ้งเตือน NAV: คำนวณในเครื่องผู้ใช้ ทั้งใน sw.js (ตอนได้สัญญาณ) และในแอป (ตัวอย่าง)
   nav  = {'2569-12-15': {values: {แผน: ราคา}}}  (data/nav.json)
   snap = {units: {แผน: หน่วย}, names: {แผน: ชื่อสั้น}, money, drop, until, peaks: {แผน: {v, d}}, notified, alerted: {แผน: true}}
   until = วันหมดสิทธิ์ Pro (ไม่ใส่ = ไม่ตรวจ ใช้ตอนแสดงตัวอย่าง)
   คืน {title, body, snap, ended} · ended = หมดสิทธิ์แล้ว ให้ sw.js เลิกรับสัญญาณ · ไม่แตะเครือข่ายหรือหน้าจอ (ทดสอบด้วย scripts/test-extras.mjs) */
(function (root) {
  const MTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const DROP_DAYS = 90; // จุดสูงสุดย้อนหลังกี่วัน
  const day = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y - 543, m - 1, d) / 864e5; };
  const short = s => { const [, m, d] = s.split('-').map(Number); return `${d} ${MTH[m - 1]}`; };
  const fmt = (x, dp) => Math.abs(x).toLocaleString('en-US', {minimumFractionDigits: dp, maximumFractionDigits: dp});
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const sign = x => x > 0 ? '+' : x < 0 ? '−' : '';
  function pushMessage(nav, snap, now) {
    if (snap?.until <= now) return {title: 'แจ้งเตือน NAV หยุดแล้ว', body: 'สิทธิ์ Pro ครบกำหนด ถ้าต่ออายุแล้ว เปิดแอปหนึ่งครั้งเพื่อรับแจ้งเตือนต่อ', snap, ended: true};
    const dates = Object.keys(nav || {}).filter(d => nav[d]?.values).sort(), D = dates[dates.length - 1];
    const plain = {title: D ? `NAV ${short(D)} ออกแล้ว` : 'NAV ใหม่ออกแล้ว', body: 'เปิดแอปดูพอร์ตของคุณ', snap};
    const plans = Object.keys(snap?.units || {}); if (!D || !plans.length) return plain;
    const at = (p, d) => { for (let i = dates.length - 1; i >= 0; i--) if (dates[i] <= d && nav[dates[i]].values[p] > 0) return nav[dates[i]].values[p]; return null; };
    // เทียบกับ NAV ที่แจ้งครั้งก่อน ถ้าข้ามไปหลายวันจะได้ยอดรวมของวันที่ขาดไปด้วย
    const prev = dates[dates.length - 2], base = snap.notified && snap.notified < D && snap.notified >= dates[0] ? snap.notified : prev; if (!base) return plain;
    let v0 = 0, v1 = 0; for (const p of plans) { const a = at(p, base), b = at(p, D); if (!a || !b) return plain; v0 += r2(snap.units[p] * a); v1 += r2(snap.units[p] * b); } // ปัดสตางค์รายแผนเหมือนหน้าแรก
    const gain = r2(v1 - v0), r = v0 > 0 ? gain / v0 : 0, pc = `${sign(r)}${fmt(r * 100, 2)}%`, name = p => snap.names?.[p] || p;
    const next = {...snap, notified: D, alerted: {...(snap.alerted || {})}, peaks: {...(snap.peaks || {})}}, drops = [];
    for (const p of plans) {
      const cur = at(p, D); let peak = next.peaks[p]; if (peak && day(D) - day(peak.d) > DROP_DAYS) peak = null;
      for (const d of dates) { const v = nav[d].values[p]; if (v > 0 && day(D) - day(d) <= DROP_DAYS && (!peak || v > peak.v)) peak = {v, d}; }
      if (!peak) continue; next.peaks[p] = peak; const down = (1 - cur / peak.v) * 100;
      if (!(snap.drop > 0)) continue;
      if (down >= snap.drop) { if (!next.alerted[p]) { next.alerted[p] = true; drops.push(`⚠️ แผน${name(p)}ลง ${fmt(down, 1)}% จากจุดสูงสุดใน ${DROP_DAYS} วัน (ตั้งเตือนไว้ ${snap.drop}%)`); } }
      else if (down < snap.drop * .8) delete next.alerted[p]; // ฟื้นพอแล้ว ลงรอบใหม่ค่อยเตือนอีก
    }
    const word = gain > 0 ? 'กำไร' : gain < 0 ? 'ขาดทุน' : 'ไม่เปลี่ยน';
    return {title: `NAV ${short(D)}: ${snap.money ? `${sign(gain)}${fmt(gain, 2)} บาท (${pc})` : `พอร์ต ${pc}`}`, body: [`${word}เทียบ NAV ${short(base)}`, ...drops].join('\n'), snap: next};
  }
  root.pushMessage = pushMessage; root.DROP_DAYS = DROP_DAYS;
  if (typeof module !== 'undefined') module.exports = {pushMessage, DROP_DAYS};
})(typeof self !== 'undefined' ? self : globalThis);
