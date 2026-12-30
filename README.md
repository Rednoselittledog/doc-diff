# Docs Diff

**[English below](#english)**

เทียบเอกสารสองเวอร์ชัน แล้วดูว่าแก้อะไรไปบ้างบนหน้าเอกสารจริง รองรับ Word, PDF, TXT และ Markdown (`.md`) ใช้ได้ทั้งภาษาไทยและอังกฤษ ทั้งหมดทำงานในเบราว์เซอร์ ไฟล์ไม่ถูกส่งออกจากเครื่อง

**ลองใช้:** https://docsdiff.vercel.app (มีไฟล์ตัวอย่างให้กดลองสามชุด ไม่ต้องมีไฟล์เอง)

**ทำโดย** แอดปลานิล · ติดตามได้ที่เพจ Facebook [ติดบัฟ AI ขึ้นแรงค์ S+](https://www.facebook.com/1459073940633487)

**หน้าแรก:** ลากไฟล์สองเวอร์ชันมาวาง แล้วเทียบให้ทันที

![ลากไฟล์สัญญาสองเวอร์ชันมาวางบนหน้าแรก แล้วขึ้นผลเทียบ](docs/home-th.gif)

**หน้าเปรียบเทียบ:** กดลูกศรไปทีละจุดที่แก้ สองฝั่งเลื่อนไปด้วยกัน

![กดลูกศรไปทีละจุดที่แก้ในคู่มือพนักงานสองเวอร์ชัน แล้วเลื่อนอ่านพร้อมกันสองฝั่ง](docs/compare-th.gif)

## วิธีใช้

1. ลากไฟล์มาวางบนหน้าเว็บ หรือกด **เลือกไฟล์** จะใส่ทีละไฟล์หรือหลายไฟล์พร้อมกันก็ได้
2. ให้เวอร์ชันเก่าอยู่ช่อง **ฉบับเก่า** และเวอร์ชันใหม่อยู่ช่อง **ฉบับใหม่** ถ้าวางทั้งสองไฟล์พร้อมกันที่หน้าแรก เว็บจะเรียงให้จากวันที่ของไฟล์ ถ้าสลับกันอยู่ให้กดปุ่มลูกศรตรงกลาง
3. ดูผล: **สีแดง** คือข้อความที่ถูกลบ **สีเขียว** คือข้อความที่เพิ่มเข้ามา
4. กดลูกศรขึ้นลง หรือ `Alt+↑` / `Alt+↓` เพื่อไปทีละจุดที่แก้

ถ้าใส่เกินสองไฟล์ ไฟล์ที่เหลือจะรออยู่ในรายการ ลากไฟล์ไปวางช่องฉบับเก่าหรือฉบับใหม่ หรือกดปุ่มฉบับเก่า / ฉบับใหม่ที่ไฟล์นั้น เพื่อเปลี่ยนคู่ที่เทียบ

ไม่แน่ใจตรงไหน กด **วิธีใช้** มุมขวาบน มีคลิปสั้นให้ดูทีละเรื่อง และกดลองกับไฟล์ตัวอย่างต่อได้เลย

## ทำอะไรได้บ้าง

- **เห็นบนหน้าเอกสารจริง** ไฮไลต์จุดที่แก้ลงบนหน้าเอกสาร พร้อมตารางและการจัดหน้า ไม่ต้องไล่หาเองว่าอยู่ตรงไหน
- **ตัดคำภาษาไทย** ภาษาไทยไม่เว้นวรรคระหว่างคำ แอปจึงตัดคำก่อนเทียบ ผลที่ได้เป็นทั้งคำ ไม่ใช่ตัวอักษรกระจัดกระจาย
- **เลื่อนสองฝั่งพร้อมกัน** จับคู่จากข้อความที่ตรงกัน ถึงฝั่งหนึ่งจะเพิ่มมาหลายหน้า อีกฝั่งก็ยังตามทัน
- **ซูมและเลือกข้อความพร้อมกัน** เลือกข้อความฝั่งหนึ่ง อีกฝั่งจะไฮไลต์ส่วนที่ตรงกันให้
- **สามมุมมอง** หน้าเอกสาร, ข้อความสองคอลัมน์ และข้อความคอลัมน์เดียว (ค่าเริ่มต้นบนมือถือ)
- **ภาษาไทยและอังกฤษ** เลือกตามภาษาของเบราว์เซอร์ให้ก่อน เปลี่ยนได้ที่ปุ่มมุมขวาบน
- **ธีมสว่างและมืด**

## ความเป็นส่วนตัว

แอปนี้ไม่มีเซิร์ฟเวอร์รับไฟล์ การเปิดและเทียบเอกสารเกิดขึ้นในเบราว์เซอร์ทั้งหมด หน้าเว็บติดต่อภายนอกแค่สองอย่าง คือโหลดฟอนต์จาก Google Fonts และนับจำนวนครั้งที่มีคนเข้าเว็บผ่าน [Abacus](https://v2.jasoncameron.dev/abacus/) การนับไม่ส่งชื่อไฟล์หรือเนื้อหาเอกสาร แต่บริการทั้งสองจะเห็น IP ของผู้เข้าเว็บเหมือนการเปิดเว็บทั่วไป

## ข้อจำกัด

- เทียบเฉพาะข้อความ ถ้าแก้แค่รูปภาพ สี หรือขนาดตัวอักษร จะไม่ขึ้นว่าเปลี่ยน
- ไฟล์ `.md` ในมุมมองเอกสารจะไม่โหลดรูป (แสดงชื่อรูปแทน) และแสดงแท็ก HTML เป็นข้อความ ถ้าแก้แค่เครื่องหมายจัดรูปแบบหรือลิงก์ ให้ดูในมุมมองข้อความ ซึ่งเทียบจากข้อความต้นฉบับ
- PDF ที่สแกนมาเป็นภาพเทียบไม่ได้ เพราะไม่มีข้อความให้อ่าน แอปจะแจ้งว่าหน้าไหนอ่านไม่ได้
- ไม่รองรับ `.doc` รุ่นเก่า ให้บันทึกเป็น `.docx` ก่อน และไฟล์ที่ใส่รหัสผ่านต้องเอารหัสออกก่อน
- หน้าเอกสาร Word อาจจัดวางไม่ตรงกับในโปรแกรม Word ทุกจุด
- ถ้าสองไฟล์ต่างกันมากจนเทียบทีละคำไม่ทัน แอปจะเทียบบางส่วนทีละบรรทัดแทน และแจ้งให้รู้

## รันในเครื่อง

ต้องมี Node.js 22.22.3, 24.15 หรือใหม่กว่า

```bash
git clone https://github.com/Rednoselittledog/doc-diff.git
cd doc-diff
npm install
npm run dev      # เปิด http://localhost:3000
```

```bash
npm test         # เทสต์ส่วนที่ใช้เทียบข้อความ
npm run build    # สร้างเว็บแบบ static ไว้ที่ .output/public
```

## ทำงานอย่างไร

1. **เปิดไฟล์** `docx-preview` วาดหน้า Word และ `pdf.js` วาดหน้า PDF พร้อมชั้นข้อความ ส่วน `marked` แปลง Markdown เป็นหน้าเอกสาร
2. **ตัดคำ** ใช้ `Intl.Segmenter` ที่มีในเบราว์เซอร์ จึงไม่ต้องโหลดพจนานุกรมเพิ่ม
3. **เทียบ** ใช้ `diff` ใน Web Worker หน้าเว็บจึงยังใช้งานได้ระหว่างเทียบไฟล์ยาว และจำกัดเวลาไว้ไม่ให้ค้าง
4. **ทำเครื่องหมาย** นำตำแหน่งที่ต่างกันกลับไปไฮไลต์บนหน้าเอกสาร

| ไฟล์ | หน้าที่ |
| --- | --- |
| `app/app.vue` | หน้าหลัก และการจัดการไฟล์ |
| `app/utils/diff.ts` | ตัดคำและเทียบข้อความ |
| `app/utils/docs.ts` | เปิดไฟล์ วาดหน้า และใส่ไฮไลต์ |
| `app/utils/markdown.ts` | แปลง Markdown อย่างปลอดภัย |
| `app/utils/i18n.ts` | ข้อความภาษาไทยและอังกฤษ |
| `app/utils/scroll.ts` | จับคู่ตำแหน่งสำหรับเลื่อนพร้อมกัน |
| `app/workers/diff.worker.ts` | งานเทียบที่แยกออกจากหน้าเว็บ |
| `test/diff.test.ts` | เทสต์ |

สร้างด้วย Nuxt 4, Vue 3, TypeScript, Tailwind CSS และ shadcn-vue

---

## English

Compare two versions of a document and see every edit marked on the real page. Works with Word, PDF, TXT and Markdown (`.md`), in English and Thai. Everything runs in your browser, so your files never leave your device.

**Try it:** https://docsdiff.vercel.app (three sets of example files are included)

**Made by** แอดปลานิล · Follow on Facebook: [ติดบัฟ AI ขึ้นแรงค์ S+](https://www.facebook.com/1459073940633487)

**Start page:** drop two versions and the comparison starts.

![Two versions of a contract are dropped on the start page and compared](docs/home.gif)

**Comparison:** step from change to change while both sides move together.

![The arrows step through the changes in two versions of a handbook, then both sides scroll together](docs/compare.gif)

### How to use it

1. Drop files on the page or press **Choose files**. Add them one at a time or several at once.
2. Put the old version in **Before** and the new one in **After**. Drop both on the start page and the file dates decide the order. If they are the wrong way round, press the arrows between them.
3. Read the result: **red** is text that was removed, **green** is text that was added.
4. Use the up and down arrows, or `Alt+↑` / `Alt+↓`, to go from change to change.

With more than two files, the rest wait in a list. Drag one onto Before or After, or press Before / After on it, to change which pair is compared.

Not sure about something? **How to use**, top right, shows each step as a short clip and lets you try it on example files.

### What it does

- **Marks edits on the real page**, with its tables and layout, so you can see where each change is.
- **Understands Thai words.** Thai has no spaces between words, so the app splits the text into words first. Changes show as whole words, not scattered characters.
- **Scrolls both sides together**, matched by the text they share. If one side gains several pages, the other still keeps up.
- **Zooms and selects together.** Select text on one side and the matching text lights up on the other.
- **Three views:** document pages, text in two columns, and text in one column (the default on phones).
- **English and Thai.** Starts in your browser's language; switch with the button at the top right.
- **Light and dark themes.**

### Privacy

There is no server that receives files. Documents are opened and compared entirely in the browser. The page contacts two outside services: Google Fonts for its fonts, and [Abacus](https://v2.jasoncameron.dev/abacus/) to count visits. The count includes no file names or document content, but both services see a visitor's IP address, as any website does.

### Limits

- Only text is compared. A change to just an image, a colour or a font size does not show.
- On the document page, `.md` pictures are not loaded (their names show instead) and HTML tags appear as text. If only formatting marks or links changed, use the text view, which compares the source.
- Scanned PDFs can't be compared because they contain no text. The app says which pages it can't read.
- Old `.doc` files are not supported; save them as `.docx` first. Remove the password from protected files first.
- Word pages may not be laid out exactly as they are in Word.
- If two files differ too much to compare word by word in time, parts are compared line by line, and the app says so.

### Run it locally

Needs Node.js 22.22.3, 24.15 or newer.

```bash
git clone https://github.com/Rednoselittledog/doc-diff.git
cd doc-diff
npm install
npm run dev      # opens at http://localhost:3000
```

```bash
npm test         # tests for the comparison code
npm run build    # static site in .output/public
```

### How it works

1. **Open:** `docx-preview` draws Word pages; `pdf.js` draws PDF pages with a text layer; `marked` turns Markdown into a page.
2. **Split into words:** the browser's own `Intl.Segmenter`, so there is no dictionary to download.
3. **Compare:** `diff` in a Web Worker, so the page stays usable with long files. A time limit keeps it from hanging.
4. **Mark:** the differences are placed back on the document pages as highlights.

| File | What it does |
| --- | --- |
| `app/app.vue` | Main page and file handling |
| `app/utils/diff.ts` | Word splitting and comparison |
| `app/utils/docs.ts` | Opens files, draws pages, adds highlights |
| `app/utils/markdown.ts` | Turns Markdown into safe HTML |
| `app/utils/i18n.ts` | English and Thai text |
| `app/utils/scroll.ts` | Matches positions for synced scrolling |
| `app/workers/diff.worker.ts` | Runs the comparison off the main thread |
| `test/diff.test.ts` | Tests |

Built with Nuxt 4, Vue 3, TypeScript, Tailwind CSS and shadcn-vue.
