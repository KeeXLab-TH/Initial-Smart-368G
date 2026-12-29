# ZT 368G Studio — iOS IPA Project (Capacitor)

โปรเจกต์ห่อเว็บ **ZT 368G Studio** ให้เป็นแอป iOS (`.ipa`) โดยไม่ต้องมีเครื่อง Mac  
ตั้งค่า `CapacitorHttp` และ `Info.plist` มาให้เรียบร้อยแล้ว เพื่อให้เชื่อมต่อกับ Wi-Fi รถที่ `http://192.168.3.1:8080` ได้โดยไม่ติดปัญหา CORS

---

## วิธี Build ไฟล์ `.ipa` ฟรี (ผ่าน GitHub Actions)

1. สร้าง Repository ใหม่บน GitHub (แนะนำเป็น **Public** เพื่อให้ใช้โควต้า macOS runner ฟรีได้เต็มที่)
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์ `ios-app/` นี้ขึ้นไป (ให้ไฟล์ `package.json`, `www/`, และ `.github/workflows/build-ios-ipa.yml` อยู่ที่ root ของ repo)
   ```powershell
   cd d:\Zontes368GV2\ios-app
   git init
   git add .
   git commit -m "Initial ZT 368G Studio iOS app"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO>.git
   git push -u origin main
   ```
3. เข้าไปที่แท็บ **Actions** บน GitHub → เลือก workflow **Build iOS IPA (Unsigned)** → รอจนขึ้นสีเขียว (~5–10 นาที)
4. กดดาวน์โหลด Artifact ชื่อ **`ZT368GStudio-unsigned-ipa`** แล้วแตกไฟล์ `.zip` จะได้ **`ZT368GStudio-unsigned.ipa`**

---

## วิธีติดตั้งลง iPhone จาก Windows (ฟรี)

### ใช้ Sideloadly (ง่ายที่สุด)
1. ติดตั้ง **iTunes** (เวอร์ชันเว็บ Apple) และ **Sideloadly** บน Windows
2. เสียบสาย iPhone เข้ากับคอม และกด **Trust** บนหน้าจอ iPhone
3. เปิด **Sideloadly** → ลากไฟล์ `ZT368GStudio-unsigned.ipa` ใส่
4. กรอก **Apple ID** (ใช้บัญชีฟรีได้) → กด **Start**
5. บน iPhone เข้า **Settings → General → VPN & Device Management** → เลือกชื่อ Apple ID ของคุณ → กด **Trust**
6. เปิดแอป **ZT 368G Studio** ได้เลย (อนุญาต **Local Network** ตอนแอปถามครั้งแรก)

> **หมายเหตุสำหรับ Apple ID ฟรี:** แอปจะมีอายุ **7 วัน** หลังครบ 7 วันแค่เสียบสายกด Sign/Refresh ใน Sideloadly หรือใช้ AltStore Refresh ผ่าน Wi-Fi ได้เรื่อยๆ

---

## ถ้าอัปเดตหน้าเว็บใน `studio/`
รันคำสั่งนี้ในเครื่องก่อน push ขึ้น GitHub:
```powershell
node ios-app/scripts/copy-web.mjs
```

## สิ่งที่ Workflow ตั้งค่าให้ใน `Info.plist` อัตโนมัติ
- `NSLocalNetworkUsageDescription` — ขออนุญาตเข้าถึง `192.168.3.1:8080`
- `NSAppTransportSecurity` (`NSAllowsLocalNetworking = true`, `NSAllowsArbitraryLoads = true`) — อนุญาต `http://` ในวง LAN
- `NSBluetoothAlwaysUsageDescription` — เผื่อต่อยอด Bluetooth LE ในอนาคต
- `UIFileSharingEnabled` & `LSSupportsOpeningDocumentsInPlace` — ให้ไฟล์ที่ Export ดูได้ในแอป Files
