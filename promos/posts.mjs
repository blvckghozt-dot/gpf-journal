// โพสต์โปรโมตฟีเจอร์ของเพจ GPF Journal (ลงเฉพาะวันที่ไม่มี NAV ใหม่) ใช้โดย scripts/post-promo-fb.mjs และ scripts/shot-promo.mjs
// ภาพแคปจากแอปจริงด้วย "พอร์ตสมมติ" (ด้านล่าง) ไม่มีข้อมูลของใคร · อย่าเขียนตัวเลขผลตอบแทนในข้อความ เพราะภาพใช้ NAV ล่าสุดเสมอ
// pro: true = ฟีเจอร์ Pro ข้อความจะเติมให้เองว่าใช้ฟรีถึง 31 ธ.ค. 2569 หรือเป็นของสมาชิก Pro

export const SITE = 'https://gpf-journal.mathaday.app';
export const PRO_START = Date.parse('2027-01-01T00:00:00+07:00');

// พอร์ตสมมติ: เงินเดือน 30,000 บาท เริ่ม ม.ค. 2565 นำส่งทุกเดือน ย้ายแผน 2 ครั้งตามวันที่กำหนดไว้ตายตัว
// สัดส่วนตั้งขึ้นเพื่อให้เห็นหน้าจอครบ ไม่ได้เลือกจากผลตอบแทน และไม่ใช่คำแนะนำ ห้ามปรับย้อนหลังให้ผลดูดีขึ้น
export const DEMO = `(async () => {
  const plan = [['2565-01-01', {'ลงทุนพื้นฐานทั่วไป': 1}], ['2567-01-15', {'เชิงรุก 65': 1}], ['2568-07-15', {'ลงทุนพื้นฐานทั่วไป': .4, 'หุ้นต่างประเทศ': .3, 'ตราสารหนี้': .2, 'ทองคำ': .1}]];
  const px = (p, d) => navInterp(p, d2t(d)).v, txns = [], detail = [], h = {}; let mix = plan[0][1], k = 1;
  const last = NAVDATES[NAVDATES.length - 1];
  for (let y = 2565; y <= +last.slice(0, 4); y++) for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0'), d = y + '-' + mm + '-26';
    if (plan[k] && plan[k][0].slice(0, 7) === y + '-' + mm) {
      const sd = plan[k][0]; let tot = 0;
      for (const p in h) { const v = h[p] * px(p, sd); tot += v; txns.push({date: sd, kind: 'switch_out', plan: p, nav: px(p, sd), units: -h[p], amount: -v}); delete h[p]; }
      mix = plan[k][1]; k++;
      for (const p in mix) { const v = tot * mix[p]; h[p] = v / px(p, sd); txns.push({date: sd, kind: 'switch_in', plan: p, nav: px(p, sd), units: h[p], amount: v}); }
    }
    if (d > last) break;
    const sal = 25000 + (y - 2565) * 1250, c = {saving: sal * .03, extra: 0, match: sal * .03, comp: sal * .02}, total = sal * .08;
    detail.push({date: d, kind: 'contrib', initial: 0, ...c, total});
    for (const p in mix) { const u = total * mix[p] / px(p, d); h[p] = (h[p] || 0) + u; txns.push({date: d, kind: 'contrib', plan: p, nav: px(p, d), units: u, amount: total * mix[p]}); }
  }
  store.set('sharePlans', true); store.set('shareStory', false); store.set('retPlan', {birth: '1990-05-10', start: '2022-01-01', salary: 30000, target: 35000});
  store.set('pro', {expires: 4e12}); store.set('installHide', true); store.set('lastBackup', Date.now()); store.set('payDismiss', lastPay(payRounds())?.date || '');
  await saveLedger({txns, detail, summary: [], files: []}); store.set('chkDismiss', dataChecklist().filter(x => x.st !== 'ok').map(x => x.t).join('|')); render();
})()`;

// js: คำสั่งพาไปหน้าที่จะแคป · top: ข้อความของส่วนที่อยากให้อยู่บนสุดของภาพ (exact: true = เริ่มที่ข้อความนั้นเอง ไม่ใช่ทั้งการ์ด)
export const POSTS = [
  { id: 'switch', head: ['ย้ายแผน กบข. ที่ผ่านมา', 'ได้หรือเสียกี่บาท?'], js: `S.histSeg='eras';goTab('history')`, top: 'ไทม์ไลน์',
    text: 'ย้ายแผน กบข. มาแล้วกี่ครั้ง แล้วแต่ละครั้งคุ้มไหม? 🤔\n\nGPF Journal เทียบให้ทุกครั้งที่คุณย้ายแผน ว่าเงินก้อนนั้นตอนนี้มีเท่าไร และถ้าอยู่แผนเดิมจะมีเท่าไร เห็นเป็นบาทเลย\n\nใส่ PDF จากแอป My GPF แล้วแอปคำนวณให้ ไฟล์อ่านในเครื่องคุณ ไม่ส่งไปที่ไหน' },
  { id: 'quick', head: ['รู้ผลพอร์ต กบข. ของคุณ', 'ใน 30 วินาที'], js: `S.ledger=null;recompute();S.quickAmt='500000';S.quickRows=[{plan:'ลงทุนพื้นฐานทั่วไป',w:100}];goTab('home')`, top: 'ลองดูใน 30 วินาที',
    text: 'อยากรู้ว่าวันนี้เงิน กบข. ขึ้นหรือลงกี่บาท? ใช้เวลาแค่ 30 วินาที ⏱️\n\n1️⃣ ใส่ยอดเงินคร่าว ๆ\n2️⃣ เลือกแผนที่ถืออยู่\n3️⃣ กดดูพอร์ต\n\nยังไม่ต้องสมัคร ยังไม่ต้องโหลดไฟล์อะไร' },
  { id: 'sim', pro: true, head: ['ถ้าเงินของคุณอยู่แผนอื่น', 'วันนี้จะมีเท่าไร?'], js: `S.simWin='3Y';goTab('funds')`, top: 'ถ้าใช้แผนอื่น จะได้เท่าไร',
    text: 'ถ้าเงินนำส่งทุกเดือนของคุณไปอยู่แผนอื่นแทน วันนี้จะมีเท่าไร? 💭\n\nGPF Journal จำลองทุกแผนด้วยเงินนำส่งจริงของคุณ แล้วเทียบกับพอร์ตจริงเป็นบาท เลือกดูย้อนหลัง 1 ปี 3 ปี 5 ปี หรือตั้งแต่เริ่มก็ได้' },
  { id: 'day', head: ['แชร์ผลพอร์ตรายวัน', 'โดยไม่โชว์จำนวนเงิน'], js: `goTab('home');sheetShare('day')`, top: null, wait: 3000,
    text: 'อยากอวดพอร์ต แต่ไม่อยากบอกว่ามีเงินเท่าไร 😎\n\nGPF Journal ทำภาพแชร์ให้ได้เลย มีทั้งผลรายวัน ปีนี้ 1 ปี และผลการย้ายแผน แสดงแค่ % ไม่มีจำนวนเงิน ชื่อ หรือเลขสมาชิก จะซ่อนชื่อแผนด้วยก็ได้\n\nลองทำแล้วเอามาโพสต์ใต้คอมเมนต์กันครับ 👇' },
  { id: 'gov', head: ['รัฐช่วยออมให้คุณ', 'ไปแล้วเท่าไร?'], js: `goTab('home')`, top: 'ใครออมให้คุณ',
    text: 'เงิน กบข. ไม่ได้มาจากเงินเดือนเราอย่างเดียว รัฐช่วยเติมให้ด้วยทุกเดือน 💰\n\nGPF Journal แยกให้เห็นว่า เงินสะสมของคุณ เงินสมทบ และเงินชดเชยจากรัฐ รวมกันมาแล้วเท่าไร และทุก 1 บาทที่คุณส่ง รัฐเติมให้อีกกี่บาท' },
  { id: 'retire', pro: true, head: ['เกษียณแล้ว', 'จะมีเงินใช้เดือนละเท่าไร?'], js: `goTab('retire')`, top: 'รายได้ต่อเดือนหลังเกษียณ', exact: true,
    text: 'เกษียณแล้วจะมีเงินใช้เดือนละเท่าไร? 🏖️\n\nใส่วันเกิด วันบรรจุ และเงินเดือน GPF Journal จะประมาณให้ทั้งบำนาญและเงิน กบข. พร้อมบอกว่าต้องออมเพิ่มกี่ % ถึงจะได้ตามเป้าที่ตั้งไว้\n\nตัวเลขเป็นการประมาณการตามสมมติฐานที่กรอก' },
  { id: 'rank', head: ['ปีนี้แผน กบข. ไหน', 'ขึ้นหรือลงเท่าไร?'], js: `S.fundSort='YTD';goTab('funds');const c=document.querySelector('#v-funds .chips')?.parentElement;if(c)c.style.display='none';document.querySelectorAll('table.score tr').forEach(r=>{const m=r.children[3];if(m)m.style.display='none'});document.querySelectorAll('table.score span').forEach(e=>{if(e.textContent.trim()==='เหมาะ')e.remove()})`, top: 'ตารางเปรียบเทียบ',
    text: 'ดูผลตอบแทน กบข. ทุกแผนในตารางเดียว 📊\n\nเรียงได้ทั้งวันล่าสุด 1 เดือน และตั้งแต่ต้นปี อัปเดตตาม NAV ที่ กบข. ประกาศ แผนที่คุณถืออยู่จะมีป้ายบอกไว้ให้เห็นทันที\n\nอันดับเปลี่ยนได้ตลอด ใช้ดูประกอบกับเวลาที่เหลือก่อนเกษียณและความเสี่ยงที่รับได้ด้วยนะครับ' },
  { id: 'home', head: ['สมุดบัญชี กบข.', 'ที่เห็นกำไรจริงของคุณ'], js: `goTab('home')`, top: 'มูลค่าพอร์ตรวม',
    text: 'เงิน กบข. ที่เห็นในบัญชี เป็นเงินที่ส่งเองเท่าไร เป็นกำไรเท่าไร? 🔍\n\nGPF Journal แยกเงินต้นกับกำไรให้ พร้อมผลตอบแทนเฉลี่ยต่อปีที่คิดตามจังหวะเงินเข้าจริงทุกเดือน ดูได้ทั้งรายวัน รายเดือน และรายปี\n\nข้อมูลเก็บในเครื่องของคุณ ไม่มีโฆษณา' },
];

export function postText(p, now = Date.now()) {
  const pro = !p.pro ? '' : now < PRO_START ? '\n\n🎁 ส่วนนี้ใช้ฟรีถึง 31 ธ.ค. 2569' : '\n\n⭐ ส่วนนี้เป็นของสมาชิก Pro ส่วนพอร์ต ประวัติ และการบันทึกใช้ได้ฟรี';
  return `${p.text}${pro}\n\n👉 ${SITE}\n\nภาพจากพอร์ตสมมติ ไม่ใช่คำแนะนำการลงทุน ผลตอบแทนในอดีตไม่รับประกันอนาคต · GPF Journal ไม่ใช่แอปทางการของ กบข.\n#กบข #GPF #GPFJournal`;
}
