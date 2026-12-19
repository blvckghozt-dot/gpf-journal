// node scripts/test-extras.mjs : ข้อความแจ้งเตือน NAV และ NAV เฉลี่ย ไม่ใช้เครือข่าย
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx = vm.createContext({console, Date}); // โหลดแบบเดียวกับเบราว์เซอร์: สคริปต์ธรรมดา ใช้ global ร่วมกัน
for (const f of ['push-calc.js', 'extras.js']) vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx);
const {pushMessage, avgCost} = ctx, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

/* ---------- แจ้งเตือน ---------- */
const now = Date.parse('2027-01-10T10:00:00+07:00'), later = now + 1e9;
const nav = {'2569-12-30': {values: {ก: 10, ข: 20}}, '2570-01-05': {values: {ก: 11, ข: 20}}, '2570-01-06': {values: {ก: 10.45, ข: 20}}};
const snap = {units: {ก: 100, ข: 10}, names: {ก: 'กอ'}, money: true, drop: 5, until: later, peaks: {}, notified: '2570-01-05', alerted: {}};
let m = pushMessage(nav, snap, now);
assert.equal(m.title, 'NAV 6 ม.ค.: −55.00 บาท (−4.23%)'); assert.match(m.body, /ขาดทุนเทียบ NAV 5 ม\.ค\./); assert.match(m.body, /แผนกอลง 5\.0% จากจุดสูงสุด/);
assert.equal(m.snap.notified, '2570-01-06'); assert.equal(m.snap.alerted.ก, true); assert.equal(snap.alerted.ก, undefined);
const nav2 = {...nav, '2570-01-07': {values: {ก: 10.4, ข: 20}}};
assert.doesNotMatch(pushMessage(nav2, m.snap, now).body, /⚠️/, 'ลงต่อ ไม่เตือนซ้ำ');
const up = pushMessage({...nav2, '2570-01-08': {values: {ก: 10.9, ข: 20}}}, m.snap, now); assert.equal(up.snap.alerted.ก, undefined, 'ฟื้นแล้วเริ่มนับใหม่');
assert.match(pushMessage(nav, {...snap, notified: '2569-12-30'}, now).title, /\+45\.00 บาท/, 'ข้ามวัน: รวมทุกวันที่ขาดไป');
assert.equal(pushMessage(nav, {...snap, money: false}, now).title, 'NAV 6 ม.ค.: พอร์ต −4.23%');
const end = pushMessage(nav, {...snap, until: now - 1}, now); assert.equal(end.ended, true); assert.doesNotMatch(end.title + end.body, /\d|⚠️/, 'หมด Pro: ไม่บอกยอด ไม่เตือนแผนลง'); assert.equal(m.ended, undefined); assert.match(pushMessage(nav, {...snap, until: undefined}, now).title, /55\.00/, 'ตัวอย่างไม่ตรวจสิทธิ์');
assert.doesNotMatch(pushMessage(nav, {...snap, drop: 0}, now).body, /⚠️/);
assert.match(pushMessage(nav, {...snap, drop: 10, peaks: {ก: {v: 12, d: '2569-12-01'}}}, now).body, /ลง 12\.9%/, 'ใช้จุดสูงสุดที่แอปเก็บไว้');
assert.doesNotMatch(pushMessage(nav, {...snap, drop: 10, peaks: {ก: {v: 12, d: '2569-09-01'}}}, now).body, /⚠️/, 'จุดสูงสุดเก่ากว่า 90 วันไม่นับ');
assert.equal(pushMessage(nav, {...snap, units: {ก: 1, ไม่มี: 1}}, now).title, 'NAV 6 ม.ค. ออกแล้ว', 'แผนไหนไม่มี NAV ต้องไม่บอกยอดผิด');
for (const s of [null, {}, {units: {}}]) assert.equal(pushMessage(nav, s, now).title, 'NAV 6 ม.ค. ออกแล้ว');
assert.equal(pushMessage({}, snap, now).title, 'NAV ใหม่ออกแล้ว');

/* ---------- NAV เฉลี่ย ---------- */
const x = (t, plan, kind, units, nav, amount = units * nav) => ({t, plan, kind, units, nav, amount});
const tx = [x(1, 'ก', 'contrib', 10, 10), x(2, 'ก', 'contrib', 10, 20), x(3, 'ก', 'switch_out', -5, 30), x(4, 'ก', 'contrib', 5, 35), x(5, 'ก', 'switch_out', -20, 40), x(5, 'ข', 'switch_in', 80, 10), x(6, 'ก', 'contrib', 2, 50)];
near(avgCost(tx, 2).ก.avg, 15); near(avgCost(tx, 3).ก.avg, 15); near(avgCost(tx, 4).ก.avg, 20);
assert.equal(avgCost(tx, 5).ก, undefined); near(avgCost(tx, 5).ข.avg, 10); near(avgCost(tx, 6).ก.avg, 50);
const op = avgCost([x(0, 'ก', 'opening', 10, 12, 0), x(1, 'ก', 'contrib', 10, 14)], 9).ก; near(op.avg, 13); assert.equal(op.approx, true);
console.log('ผ่านทุกข้อ');
