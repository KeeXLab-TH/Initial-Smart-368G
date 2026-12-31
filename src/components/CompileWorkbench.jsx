import React, { useState } from 'react';

const BUILD_TARGETS = [
  ['ipa', 'บิลด์แอป iOS (.ipa)', 'คอมไพล์ Xcode สร้างไฟล์ InitialZontesSMART.ipa'],
  ['ota', 'ปล่อยอัปเดต OTA (bundle.zip)', 'อัปเดตหน้าตา & ระบบให้แอปมือถือโหลดเองได้ทันที'],
  ['wasm', 'คอมไพล์ Rust WASM', 'บิลด์เอนจินจำลองหน้าจอใหม่'],
  ['web', 'บิลด์เว็บ (React)', 'ทดสอบคอมไพล์เว็บแอปก่อนปล่อยจริง'],
];

const MAC_URL_KEY = 'izs_mac_builder_url';

export default function CompileWorkbench({ themeId, mode, onNotify }) {
  const [macUrl, setMacUrl] = useState(() => {
    try { return localStorage.getItem(MAC_URL_KEY) || 'http://192.168.1.50:9090'; } catch { return 'http://192.168.1.50:9090'; }
  });
  const [macStatus, setMacStatus] = useState({ ok: false, text: 'ยังไม่เชื่อมต่อ' });
  const [buildTarget, setBuildTarget] = useState('ota');
  const [building, setBuilding] = useState(false);
  const [buildLog, setBuildLog] = useState('เลือกเป้าหมายแล้วกด "เริ่มคอมไพล์" ได้เลยครับ');

  function saveMacUrl(val) {
    setMacUrl(val);
    try { localStorage.setItem(MAC_URL_KEY, val); } catch {}
  }

  function appendLog(line) {
    const ts = new Date().toLocaleTimeString('th-TH', { hour12: false });
    setBuildLog((prev) => `${prev}\n[${ts}] ${line}`);
  }

  async function pingMacBook() {
    const base = macUrl.replace(/\/+$/, '');
    setMacStatus({ ok: false, text: 'กำลังเช็ก…' });
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch(`${base}/status`, { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json().catch(() => ({}));
      setMacStatus({ ok: true, text: `พร้อม · ${j.host || 'MacBook'}` });
      appendLog(`✓ เชื่อมต่อ MacBook แล้ว (${j.xcode || 'Xcode พร้อม'})`);
      onNotify?.('เชื่อมต่อ MacBook แล้ว');
    } catch (e) {
      setMacStatus({ ok: false, text: 'ออฟไลน์' });
      appendLog(`⚠ ยังติดต่อ ${base} ไม่ได้ — เปิด Terminal บน MacBook แล้วรัน: node scripts/mac_build_server.js`);
      onNotify?.('ยังเชื่อมต่อ MacBook ไม่ได้', 'warn');
    }
  }

  async function triggerRemoteBuild() {
    const base = macUrl.replace(/\/+$/, '');
    setBuilding(true);
    appendLog(`→ เริ่มคอมไพล์ ${buildTarget.toUpperCase()} บน MacBook...`);
    try {
      const r = await fetch(`${base}/build`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: buildTarget, theme: themeId, mode }),
      });
      const txt = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt}`);
      appendLog(`✓ คอมไพล์เสร็จสมบูรณ์:\n${txt.trim()}`);
      onNotify?.(`คอมไพล์ ${buildTarget.toUpperCase()} สำเร็จ`);
    } catch (e) {
      appendLog(`✕ ไม่สำเร็จ: ${e.message}`);
      onNotify?.('คอมไพล์ไม่สำเร็จ', 'warn');
    }
    setBuilding(false);
  }

  const startServerCmd = 'node scripts/mac_build_server.js';

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>คอมไพล์โปรแกรม (MacBook · Admin)</h1>
          <p>หน้าใช้งานง่ายสำหรับสั่งบิลด์แอปบน MacBook เครื่องเดียว จบใน 3 ขั้นตอน</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className={`pill ${macStatus.ok ? 'ok' : ''}`}>
            <i className="dot" />{macStatus.text}
          </span>
          <a
            className="btn"
            href="https://github.com/KeeXLab-TH/Initial-Zontes-SMART/actions"
            target="_blank"
            rel="noreferrer"
          >
            GitHub Actions
          </a>
        </div>
      </div>

      <div className="compile-grid">
        <section className="card">
          <div className="step-head">
            <span className="step-num">1</span>
            <div>
              <h3>เชื่อมต่อ MacBook</h3>
              <p>ใส่ IP ของ MacBook แล้วกดเช็กสถานะ</p>
            </div>
          </div>
          <div className="installer-ip-row" style={{ marginTop: 12 }}>
            <input
              type="text"
              value={macUrl}
              onChange={(e) => saveMacUrl(e.target.value)}
              placeholder="http://192.168.1.50:9090"
            />
            <button className="btn" onClick={pingMacBook}>เช็กสถานะ</button>
          </div>

          <div className="step-head" style={{ marginTop: 22 }}>
            <span className="step-num orange">2</span>
            <div>
              <h3>เลือกสิ่งที่ต้องการคอมไพล์</h3>
              <p>คลิกเลือก 1 รายการ</p>
            </div>
          </div>
          <div className="compile-targets">
            {BUILD_TARGETS.map(([id, title, desc]) => (
              <button
                key={id}
                className={`target-card ${buildTarget === id ? 'on' : ''}`}
                onClick={() => setBuildTarget(id)}
              >
                <b>{title}</b>
                <small>{desc}</small>
              </button>
            ))}
          </div>

          <button
            className="btn btn-blue btn-block btn-lg"
            style={{ marginTop: 16 }}
            disabled={building}
            onClick={triggerRemoteBuild}
          >
            {building ? 'กำลังคอมไพล์…' : '3) เริ่มคอมไพล์บน MacBook'}
          </button>
        </section>

        <section className="card">
          <div className="step-head">
            <span className="step-num">LOG</span>
            <div>
              <h3>ผลลัพธ์การคอมไพล์</h3>
              <p>ดูสถานะสดจาก MacBook</p>
            </div>
          </div>
          <div className="log-box" style={{ marginTop: 12, minHeight: 210 }}>{buildLog}</div>

          <div className="sec" style={{ marginTop: 16 }}>
            <h3>เปิด Server บน MacBook (รันครั้งแรกครั้งเดียว)</h3>
            <div className="installer-ip-row">
              <input readOnly type="text" value={startServerCmd} style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13 }} />
              <button
                className="btn btn-navy"
                onClick={() => {
                  navigator.clipboard.writeText(startServerCmd);
                  onNotify?.('คัดลอกคำสั่งแล้ว');
                }}
              >
                คัดลอก
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
