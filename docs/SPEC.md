# Random Me — Spec (v1)

แอปสุ่มลำดับการรายงานภายในทีม เป็นหน้าเว็บ HTML ล้วน ไม่มี DB ไม่มี server เปิดจากไฟล์ได้ทันที

## 1. Requirement ที่ตกลงกันแล้ว

| # | Requirement | ข้อตกลง |
|---|---|---|
| R1 | มีหลายทีม config ได้ | ประกาศใน `config.js` |
| R2 | config คนในแต่ละทีมได้ | array ชื่อคนในแต่ละทีม ใน `config.js` |
| R3 | สุ่มลำดับทีม + ลำดับคนในแต่ละทีม | Fisher–Yates shuffle สองชั้น (ทีม แล้วคนในทีม) |
| R4 | อ่านชัด สวย animation เฉพาะจุดจำเป็น (less is more) | ดูข้อ 4 |
| R5 | ชื่อเว็บ/ทีม/คน config ง่าย | แก้ `config.js` ไฟล์เดียว แล้ว refresh |
| R6 | HTML page, no DB | ไม่มี backend, ไม่ใช้ localStorage เก็บ config |
| R7 | UI ภาษาไทย, light theme อย่างเดียว | |
| R8 | ผลสุ่มแสดงทั้งหมดในครั้งเดียว | มี animation เข้าทีละแถว (stagger) |
| R9 | คนลา/ไม่มา: กดที่ชื่อเพื่อเอาออกจากการสุ่มชั่วคราว | สถานะอยู่ในหน่วยความจำ refresh แล้วกลับมาครบ; ทีมที่ไม่มีคนเหลือไม่ถูกสุ่ม |
| R10 | ปุ่ม "สุ่มใหม่" | |
| R11 | Font ไทยอ่านง่าย ทันสมัย + icon modern | Font: Anuphan (หรือ IBM Plex Sans Thai) woff2; Icon: Lucide (inline SVG) |
| R12 | รัน offline ได้ทั้งหมด copy โฟลเดอร์ไปเปิดได้เลย | ห้าม CDN, ห้าม ES module/fetch (เพราะ `file://`), ใช้ `<script src>` ธรรมดา |

## 2. โครงสร้างไฟล์

```
app/
  index.html        # หน้าเดียว
  config.js         # ← ผู้ใช้แก้ไฟล์นี้ไฟล์เดียว
  css/style.css
  js/shuffle.js     # logic ล้วน (ไม่แตะ DOM) ใช้ได้ทั้ง browser และ node test
  js/app.js         # render + event
  fonts/*.woff2     # font offline + LICENSE
  icons/            # (ถ้าไม่ inline ใน html)
tests/
  shuffle.test.js   # node --test
docs/
  SPEC.md, UX.md
```

## 3. รูปแบบ config.js

```js
window.APP_CONFIG = {
  title: "ลำดับการรายงานประจำสัปดาห์",
  subtitle: "Weekly Sync",            // optional
  teams: [
    { name: "Frontend", members: ["สมชาย", "สมหญิง", "อนันต์"] },
    { name: "Backend",  members: ["ปิยะ", "วรรณา"] },
  ],
};
```

- `title` ใช้ทั้ง `<title>` และหัวข้อบนหน้า
- `color` ต่อทีม: optional (ถ้าไม่ใส่ ระบบเลือกจาก palette ให้)
- config ผิดรูปแบบ (ไม่มี teams, ชื่อว่าง, ชื่อซ้ำ) → แสดงข้อความอธิบายบนหน้าเป็นภาษาไทย ไม่ white screen

## 4. หน้าจอ / พฤติกรรม

สองสถานะบนหน้าเดียว:

1. **เตรียมสุ่ม** — หัวข้อ, รายชื่อทีมและคน (chip) กดเพื่อ toggle "ไม่มา" (ขีดฆ่า+จาง), ปุ่มใหญ่ "สุ่มลำดับ", ตัวนับ "x ทีม · y คน"
2. **ผลสุ่ม** — ลำดับทีม 1..N แต่ละทีมมีลำดับคน 1..M เลขลำดับใหญ่ชัด อ่านจาก projector ได้, ปุ่ม "สุ่มใหม่" และ "กลับไปแก้รายชื่อ"

Animation (ทั้งหมดเคารพ `prefers-reduced-motion`):
- ตอนกดสุ่ม: ช่วง shuffle สั้น ≤ ~1.2s (ตัวอักษร/ชื่อสลับเร็วแล้วหยุด) แล้วแสดงผล
- ผลเข้าทีละทีม (stagger) ด้วย fade + translate เล็กน้อย
- hover/press ปุ่มนิ่มๆ ไม่มีอย่างอื่น

Keyboard: `Space`/`Enter` = สุ่ม/สุ่มใหม่, `Esc` = กลับไปหน้าเตรียม

## 5. Logic (js/shuffle.js)

- `shuffle(array, rng = Math.random)` → array ใหม่ ไม่แก้ของเดิม (Fisher–Yates)
- `drawOrder(teams, absentSet, rng)` → `[{ name, members: [...] }]` ตัดคนที่ไม่มา, ตัดทีมที่ว่าง
- `validateConfig(cfg)` → `{ ok, errors: [] }`
- export แบบ `window.RandomMe = {...}` และ `module.exports` (ถ้ามี) ให้ node test ได้

## 6. Workflow การพัฒนา

1. Opus — เก็บ requirement + spec (เอกสารนี้)
2. Opus UI/UX agent — ร่าง `docs/UX.md` + static mockup
3. Sonnet dev agent — implement + unit test (`node --test`)
4. QA agent — functional test ด้วย Playwright (file://, offline, edge case) → ไม่ผ่านส่งกลับ dev วนจนผ่าน
5. Opus UI/UX agent — proof ขั้นสุดท้าย (screenshot 1440/1024/390 + projector)
