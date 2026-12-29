# Native Modules (ระยะที่ 2) — Initial SMART 368G

ไฟล์ Swift ในโฟลเดอร์นี้เป็นโครงโมดูล Native ของ **Initial SMART 368G** ที่แยกไว้เพื่อไม่ให้รบกวนการ Build `.ipa` หลักผ่าน Capacitor:

1. **`BLEManager.swift`** — CoreBluetooth helper สำหรับสแกนและรับข้อมูลจากเซนเซอร์เสริม (เช่น TPMS / OBD2 BLE)
2. **`LiveActivityAttributes.swift`** — Data model สำหรับ **Live Activities (Dynamic Island / Lock Screen)** ของ `ActivityKit` (ต้องสร้าง Widget Extension target เพิ่มใน Xcode)
3. **`AppIntents.swift`** — รองรับ **Siri Shortcuts** (iOS 16+)

## แนวทางเปิดใช้ใน Xcode บน MacBook Air M1
- **Siri Shortcuts & BLE:** ลาก `AppIntents.swift` และ `BLEManager.swift` เข้า target `App` ใน Xcode แล้วกด `Cmd + R`
- **Live Activities:** ใน Xcode ไปที่ `File → New → Target → Widget Extension` → ติ๊ก `Include Live Activity` → แชร์ `LiveActivityAttributes.swift` ทั้ง 2 target
- **SmartDeviceLink (SDL):** เพิ่ม Swift Package `https://github.com/smartdevicelink/sdl_ios` สำหรับหน้าจอรถที่รองรับโปรโตคอล SDL
- **AirPlay / Screen Mirroring:** ใช้ `AVRoutePickerView` (AVKit) หรือ `ReplayKit` Broadcast Extension
