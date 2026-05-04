# LINE Mini Order System + Supabase

ระบบสั่งซื้อสินค้าผ่าน LINE แบบไม่ต้องมีเว็บหน้าร้าน ลูกค้าพิมพ์ `ดูสินค้า` แล้วบอทส่งสินค้าเป็น Flex Message จากนั้นกดเพิ่มลงตะกร้าและพิมพ์ `สั่งซื้อ` เพื่อรับสรุปบิลพร้อม QR PromptPay

## ฟีเจอร์

- ดูสินค้าใน LINE Flex Message
- เพิ่มสินค้าลงตะกร้าด้วยปุ่ม LINE postback
- สรุปตะกร้าและสร้างออเดอร์
- สร้าง QR PromptPay ตามยอดรวม
- หลังบ้านเพิ่ม/แก้ไข/ลบสินค้า
- หลังบ้านอัปโหลดรูปสินค้าเข้า Supabase Storage
- รายงานยอดขายรายวัน
- แจ้งเตือนร้านค้าเมื่อมีออเดอร์ใหม่ผ่าน LINE push message
- เก็บข้อมูลถาวรใน Supabase Free plan

## โครงสร้างโปรเจค

```text
src/server.js          Express server, LINE webhook, admin API
src/db.js              Supabase database layer
src/lineMessages.js    Flex Message และข้อความตอบกลับ
src/promptpay.js       สร้าง PromptPay QR payload
public/admin.html      หน้าหลังบ้าน
public/styles.css      ดีไซน์หลังบ้าน
public/admin.js        logic หลังบ้าน
supabase/schema.sql    SQL สำหรับสร้างตารางใน Supabase
```

## 1. สร้าง Supabase ฟรี

1. เข้า https://supabase.com
2. สร้าง Project ใหม่ REWavtI5W1hJ8l13
3. ไปที่ `SQL Editor`
4. เปิดไฟล์ `supabase/schema.sql`
5. คัดลอก SQL ทั้งหมดไปรันใน SQL Editor
6. ไปที่ `Project Settings` > `API`
7. คัดลอก `Project URL` ไปใส่ `SUPABASE_URL`
8. คัดลอก `service_role secret` ไปใส่ `SUPABASE_SERVICE_ROLE_KEY`

สำคัญ: `service_role secret` ห้ามเอาไปไว้ใน frontend หรือ GitHub public repo ใช้เฉพาะใน server เท่านั้น

## 2. ตั้งค่า LINE

1. เข้า https://developers.line.biz/console/
2. สร้าง Provider
3. สร้าง Messaging API Channel
4. คัดลอก `Channel secret` ใส่ `LINE_CHANNEL_SECRET`
5. ออก `Channel access token` แบบ long-lived แล้วใส่ `LINE_CHANNEL_ACCESS_TOKEN`
6. เปิด `Use webhook`
7. ตั้ง Webhook URL เป็น:

```text
https://your-public-url.example.com/webhook
```

8. ปิด Auto-reply messages ใน LINE Official Account Manager
9. กด Verify webhook

## 3. ตั้งค่า `.env`

คัดลอกไฟล์ตัวอย่าง:

```powershell
Copy-Item .env.example .env
```

แก้ `.env`:

```env
PORT=3000
BASE_URL=https://your-public-url.example.com

LINE_CHANNEL_ACCESS_TOKEN=put_your_line_channel_access_token_here
LINE_CHANNEL_SECRET=put_your_line_channel_secret_here

SHOP_NAME=ร้านของฉัน
SHOP_PROMPTPAY_ID=0812345678
SHOP_NOTIFY_USER_ID=

ADMIN_PASSWORD=change-this-password

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=put_your_service_role_key_here
SUPABASE_IMAGE_BUCKET=product-images
```

## 4. รันโปรเจค

```powershell
npm install
npm run dev
```

เปิดหลังบ้าน:

```text
http://localhost:3000/admin
```

## 5. ทดสอบ LINE webhook ฟรีในเครื่อง

ติดตั้ง ngrok แล้วรัน:

```powershell
ngrok http 3000
```

เอา URL ที่ได้ เช่น `https://abc.ngrok-free.app` ไปใส่:

```env
BASE_URL=https://abc.ngrok-free.app
```

และตั้ง LINE Webhook URL เป็น:

```text
https://abc.ngrok-free.app/webhook
```

จากนั้น restart server

## คำสั่งในแชท LINE

- `ดูสินค้า` หรือ `เมนู`: แสดงสินค้าเป็น Flex Message
- `รายละเอียด` หรือ `วิธีสั่ง`: แสดงคำแนะนำการสั่งซื้อ
- `ตะกร้า`: ดูสินค้าในตะกร้า
- `สั่งซื้อ`: สรุปบิลและส่ง QR PromptPay
- `ล้างตะกร้า`: ล้างตะกร้า
- `รายงานวันนี้`: สรุปยอดขายวันนี้แบบข้อความ

เมื่อลูกค้าเพิ่มบอทเป็นเพื่อนครั้งแรก ระบบจะส่งข้อความต้อนรับและรายการสินค้าให้อัตโนมัติ

## การใช้งานหลังบ้าน

1. เปิด `/admin`
2. ใส่รหัสจาก `ADMIN_PASSWORD`
3. เพิ่มสินค้า ชื่อ ราคา รายละเอียด และอัปโหลดรูปสินค้า
4. ดูยอดขายและออเดอร์ล่าสุดจากหน้าเดียวกัน

รูปสินค้าจะถูกอัปโหลดเข้า Supabase Storage bucket ชื่อ `product-images` โดยอัตโนมัติ ถ้ายังไม่มี bucket ระบบจะพยายามสร้างให้ด้วย `service_role key`

## ให้ลูกค้าเห็นเมนูใน LINE หลัง Add

ระบบตอบข้อความต้อนรับอัตโนมัติจาก webhook event `follow` อยู่แล้ว เมื่อลูกค้าเพิ่มเพื่อนจะเห็นคำแนะนำและการ์ดสินค้า

ถ้าอยากมีปุ่มเมนูถาวรด้านล่างแชท ให้สร้าง Rich Menu ใน LINE Official Account Manager:

1. เข้า LINE Official Account Manager
2. ไปที่ `Home` > `Rich menus`
3. สร้าง Rich Menu ใหม่
4. เพิ่ม action แบบ `Text`
5. ตั้งข้อความปุ่มเป็น `เมนู`, `ตะกร้า`, `สั่งซื้อ`, `วิธีสั่ง`
6. Publish และตั้งเป็น Default rich menu

เมื่อผู้ใช้กดปุ่ม `เมนู` บอทจะตอบรายการสินค้าอัตโนมัติ

## Deploy ฟรี

ใช้ Render หรือ Railway ได้ โดยตั้ง Environment Variables ตาม `.env.example` และตั้ง Start Command:

```text
npm start
```

หลัง deploy แล้ว ให้เอา URL ของเว็บจริงไปใส่ `BASE_URL` และ LINE Webhook URL
