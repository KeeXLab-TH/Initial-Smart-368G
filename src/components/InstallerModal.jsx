import React, { useState } from 'react';

export default function InstallerModal({ onClose, themeId, mode, wasm, userBg, onNotify }) {
  const [target, setTarget] = useState('mock'); // 'mock' | 'bike'
  const [bikeIp, setBikeIp] = useState('http://192.168.3.1:8080');
  const [slot, setSlot] = useState('1');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState('พร้อมส่งคำสั่งติดตั้งลงรถ Zontes 368G...');

  const baseUrl = target === 'mock' ? '' : bikeIp.replace(/\/$/, '');

  function append(msg) {
    setLog((prev) => `${prev}\n${msg}`);
  }

  async function installActiveTheme() {
    setBusy(true);
    try {
      append(`→ POST ${baseUrl || '(proxy)'}/set?theme=${themeId}`);
      const r = await fetch(`${baseUrl}/set?theme=${encodeURIComponent(themeId)}`, { method: 'POST', cache: 'no-store' });
      const t = await r.text();
      append(`← ${r.status}: ${t.trim()}`);
      onNotify(`ติดตั้งธีม ${themeId} เรียบร้อย`);
    } catch (e) {
      append(`✕ Error: ${e.message}`);
    }
    setBusy(false);
  }

  async function exportAndUploadBg(uploadNow) {
    if (!userBg) {
      append('⚠ กรุณาเลือกรูปพื้นหลังก่อนในแท็บ เลเยอร์/ฟอนต์');
      return;
    }
    if (!wasm || typeof wasm.rgba_to_rgb565_dither !== 'function') {
      append('⚠ Rust WASM กำลังโหลด...');
      return;
    }
    setBusy(true);
    try {
      append('→ กำลังแปลงภาพ 1280×720 → RGB565 (Bayer 4×4 Dither) ด้วย Rust WASM...');
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 720;
      const cx = c.getContext('2d');
      const s = Math.max(1280 / userBg.width, 720 / userBg.height);
      const dw = userBg.width * s;
      const dh = userBg.height * s;
      cx.drawImage(userBg, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
      const rgba = cx.getImageData(0, 0, 1280, 720).data;
      const t0 = performance.now();
      const rgb565 = wasm.rgba_to_rgb565_dither(rgba, 1280, 720);
      const ms = (performance.now() - t0).toFixed(1);
      append(`✓ แปลงเสร็จใน ${ms} ms → ${rgb565.length.toLocaleString()} bytes (RGB565 LE)`);

      if (!uploadNow) {
        const blob = new Blob([rgb565], { type: 'application/octet-stream' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bg_${themeId}_${mode === 's' ? 'sport' : 'tour'}.raw`;
        a.click();
        onNotify('ดาวน์โหลดไฟล์ .raw (1,843,200 bytes) แล้ว');
      } else {
        const mName = mode === 's' ? 'sport' : 'tour';
        append(`→ POST ${baseUrl || '(proxy)'}/bg?m=${mName}&t=${themeId}`);
        const r = await fetch(`${baseUrl}/bg?m=${mName}&t=${themeId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: rgb565,
        });
        const t = await r.text();
        append(`← ${r.status}: ${t.trim()}`);
        onNotify('อัปโหลดภาพพื้นหลังเข้าจอรถแล้ว');
      }
    } catch (e) {
      append(`✕ Error: ${e.message}`);
    }
    setBusy(false);
  }

  async function testMineSlot() {
    setBusy(true);
    try {
      const manifest = `ZTMINE 1\nname Initial Zontes ${themeId}\ncode iz_${themeId}\n`;
      append(`→ POST ${baseUrl || '(proxy)'}/mine?n=${slot}&use=1`);
      const r = await fetch(`${baseUrl}/mine?n=${slot}&use=1`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: manifest,
      });
      const t = await r.text();
      append(`← ${r.status}: ${t.trim()}`);
    } catch (e) {
      append(`✕ Error: ${e.message}`);
    }
    setBusy(false);
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>ติดตั้งธีมลงรถ Zontes 368G</h2>
          <button className="btn" onClick={onClose}>ปิด</button>
        </div>
        <p className="hint" style={{ marginTop: 4 }}>
          ธีมที่เลือก: <b>{themeId}</b> · โหมด: <b>{mode === 's' ? 'SPORT' : 'TOUR'}</b> · แปลงภาพ <b>RGB565 (1,843,200 bytes)</b> ด้วย Rust WASM
        </p>

        <div className="grid2" style={{ marginTop: 12 }}>
          <button className={`btn ${target === 'mock' ? 'btn-primary' : ''}`} onClick={() => setTarget('mock')}>
            Mock Server (Local)
          </button>
          <button className={`btn ${target === 'bike' ? 'btn-primary' : ''}`} onClick={() => setTarget('bike')}>
            Wi-Fi รถจริง (192.168.3.1)
          </button>
        </div>

        {target === 'bike' && (
          <div style={{ marginTop: 10 }}>
            <input type="text" value={bikeIp} onChange={(e) => setBikeIp(e.target.value)} placeholder="http://192.168.3.1:8080" />
          </div>
        )}

        <div className="grid2" style={{ marginTop: 12 }}>
          <button className="btn btn-navy" disabled={busy} onClick={installActiveTheme}>
            1) สลับใช้ธีม ({themeId})
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={() => exportAndUploadBg(false)}>
            2) ส่งออก .raw (WASM)
          </button>
          <button className="btn btn-orange" disabled={busy} onClick={() => exportAndUploadBg(true)}>
            3) อัปโหลดพื้นหลัง /bg
          </button>
          <div style={{ display: 'flex', gap: 6 }}>
            <select value={slot} onChange={(e) => setSlot(e.target.value)} style={{ width: 90 }}>
              <option value="1">Slot 1</option>
              <option value="2">Slot 2</option>
              <option value="3">Slot 3</option>
            </select>
            <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={testMineSlot}>
              /mine
            </button>
          </div>
        </div>

        <div className="log-box">{log}</div>
      </div>
    </div>
  );
}
