import React, { useCallback, useEffect, useState } from 'react';

const CONTROL_BASE = 'http://127.0.0.1:8090';

function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(2)} MB`;
}

function fmtTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('th-TH', { hour12: false });
  } catch {
    return iso;
  }
}

function randomZtSsid() {
  const chars = '0123456789abcdefghijklmnopqrstuvwxyz';
  let out = 'ZT_';
  for (let i = 0; i < 9; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function FakeBikeLab({ onNotify }) {
  const [helperOnline, setHelperOnline] = useState(false);
  const [status, setStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  const [files, setFiles] = useState([]);
  const [activeTab, setActiveTab] = useState('logs'); // 'logs' | 'files' | 'guide'
  const [selectedLogId, setSelectedLogId] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [busy, setBusy] = useState(false);

  // Hotspot form
  const [ssid, setSsid] = useState('ZT_5258656bn');
  const [password, setPassword] = useState('12345678');
  const [bindIp, setBindIp] = useState(true);
  const [hsMsg, setHsMsg] = useState('');

  // Fake bike /state form
  const [bikeId, setBikeId] = useState('ZT-5258656BN');
  const [bikeTheme, setBikeTheme] = useState('bighex');
  const [bikeLic, setBikeLic] = useState('unlocked');
  const [bikePkg, setBikePkg] = useState('ALL');
  const [bikeFree, setBikeFree] = useState('142800');
  const [stateSynced, setStateSynced] = useState(false);

  const notify = useCallback((msg, kind = 'info') => {
    if (typeof onNotify === 'function') onNotify(msg, kind);
  }, [onNotify]);

  const copyText = (txt, label) => {
    navigator.clipboard?.writeText(txt).then(
      () => notify(`คัดลอก ${label} แล้ว`),
      () => notify('คัดลอกไม่สำเร็จ', 'warn')
    );
  };

  const pollAll = useCallback(async () => {
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 1600);
      const stRes = await fetch(`${CONTROL_BASE}/control/status`, { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(tm);
      if (!stRes.ok) throw new Error('offline');
      const st = await stRes.json();
      setHelperOnline(true);
      setStatus(st);
      if (st.hotspot?.lastMessage) setHsMsg(st.hotspot.lastMessage);
      if (!stateSynced && st.bikeState) {
        setBikeId(st.bikeState.id || 'ZT-5258656BN');
        setBikeTheme(st.bikeState.theme || 'bighex');
        setBikeLic(st.bikeState.lic || 'unlocked');
        setBikePkg(st.bikeState.pkg || 'ALL');
        setBikeFree(st.bikeState.free || '142800');
        setStateSynced(true);
      }

      const [logRes, fileRes] = await Promise.all([
        fetch(`${CONTROL_BASE}/control/logs`, { cache: 'no-store' }),
        fetch(`${CONTROL_BASE}/control/files`, { cache: 'no-store' }),
      ]);
      if (logRes.ok) {
        const lj = await logRes.json();
        setLogs(lj.logs || []);
      }
      if (fileRes.ok) {
        const fj = await fileRes.json();
        setFiles(fj.files || []);
      }
    } catch {
      setHelperOnline(false);
    }
  }, [stateSynced]);

  useEffect(() => {
    pollAll();
    const id = setInterval(pollAll, 1400);
    return () => clearInterval(id);
  }, [pollAll]);

  async function handleHotspotStart() {
    if (!helperOnline) {
      notify('กรุณารัน Helper บน PC ก่อน', 'warn');
      return;
    }
    setBusy(true);
    setHsMsg('กำลังตั้งค่าและเปิด Windows Mobile Hotspot…');
    try {
      const r = await fetch(`${CONTROL_BASE}/control/hotspot/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ssid, password, bindIp19216831: bindIp }),
      });
      const data = await r.json();
      setHsMsg(data.message || (data.ok ? 'เปิด Hotspot สำเร็จ' : 'เปิดไม่สำเร็จ'));
      notify(data.ok ? `ปล่อย Wi-Fi "${ssid}" แล้ว` : 'เปิด Hotspot ไม่สำเร็จ', data.ok ? 'info' : 'warn');
      await pollAll();
    } catch (e) {
      setHsMsg(`ผิดพลาด: ${e.message}`);
      notify('เรียกคำสั่งเปิด Hotspot ไม่สำเร็จ', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function handleHotspotStop() {
    if (!helperOnline) return;
    setBusy(true);
    try {
      const r = await fetch(`${CONTROL_BASE}/control/hotspot/stop`, { method: 'POST' });
      const data = await r.json();
      setHsMsg(data.message || 'ปิด Hotspot แล้ว');
      notify('ปิด Wi-Fi Hotspot แล้ว');
      await pollAll();
    } catch {
      notify('ปิด Hotspot ไม่สำเร็จ', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleTelnet() {
    if (!helperOnline) {
      notify('กรุณารัน Helper บน PC ก่อน', 'warn');
      return;
    }
    setBusy(true);
    const ep = status?.telnetRunning ? '/control/telnet/stop' : '/control/telnet/start';
    try {
      const r = await fetch(`${CONTROL_BASE}${ep}`, { method: 'POST' });
      const data = await r.json();
      notify(data.message || 'อัปเดตสถานะ Telnet แล้ว', data.ok ? 'info' : 'warn');
      await pollAll();
    } catch {
      notify('สลับ Telnet ไม่สำเร็จ', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveState() {
    if (!helperOnline) return;
    setBusy(true);
    try {
      await fetch(`${CONTROL_BASE}/control/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: bikeId.trim() || 'ZT-5258656BN',
          theme: bikeTheme.trim() || 'bighex',
          lic: bikeLic,
          pkg: bikePkg,
          free: String(Number(bikeFree) || 142800),
        }),
      });
      notify('อัปเดตค่า /state จำลองแล้ว');
      await pollAll();
    } catch {
      notify('บันทึกค่า /state ไม่สำเร็จ', 'warn');
    } finally {
      setBusy(false);
    }
  }

  async function handleClearLogs() {
    if (!helperOnline) return;
    await fetch(`${CONTROL_BASE}/control/logs/clear`, { method: 'POST' });
    setLogs([]);
    setSelectedLogId(null);
    notify('ล้างรายการคำขอแล้ว');
  }

  async function handleOpenFolder() {
    if (!helperOnline) return;
    await fetch(`${CONTROL_BASE}/control/capture/open`, { method: 'POST' });
    notify('เปิดโฟลเดอร์ไฟล์ที่ดักได้แล้ว');
  }

  async function handlePreviewFile(fileName) {
    try {
      const r = await fetch(`${CONTROL_BASE}/control/files/${encodeURIComponent(fileName)}?preview=1`);
      if (!r.ok) return;
      setPreviewData(await r.json());
    } catch {
      notify('เปิดตัวอย่างไฟล์ไม่สำเร็จ', 'warn');
    }
  }

  async function handleDeleteFile(fileName) {
    await fetch(`${CONTROL_BASE}/control/files/${encodeURIComponent(fileName)}`, { method: 'DELETE' });
    if (previewData?.fileName === fileName) setPreviewData(null);
    notify(`ลบ ${fileName} แล้ว`);
    await pollAll();
  }

  const selectedLog = logs.find((l) => l.id === selectedLogId) || null;
  const ethernetConflict = (status?.interfaces || []).some(
    (i) => i.isBikeSubnet && !i.isHotspotLikely && i.address !== '192.168.3.1'
  );
  const cmdNormal = 'cd D:\\Zontes368GV2\\initial-zontes-smart; node scripts/fake_bike_ap.js';
  const cmdAdmin = 'cd D:\\Zontes368GV2\\initial-zontes-smart; powershell -ExecutionPolicy Bypass -File scripts/start_fake_bike_ap.ps1 -Hotspot -Telnet';

  return (
    <main className="page page-fakebike">
      <div className="mobile-compile-guard">
        <div className="card" style={{ textAlign: 'center', padding: 28 }}>
          <h2 style={{ margin: '0 0 8px' }}>เฉพาะบน PC เท่านั้น</h2>
          <p className="hint" style={{ margin: 0 }}>
            หน้าจำลองรถ &amp; ปล่อย Wi-Fi ดักธีม (<code>/fakebike</code>) ใช้งานได้บนคอมพิวเตอร์ Windows เท่านั้น
          </p>
        </div>
      </div>

      <div className="desktop-only-block">
        <div className="page-head">
          <div>
            <h1>จำลองรถ &amp; ปล่อย Wi-Fi ดักธีม (Fake Bike AP)</h1>
            <p>
              URL: <code>/fakebike</code> · ปล่อย Wi-Fi ชื่อ <code>ZT_*</code> + จำลอง <code>192.168.3.1:8080</code> เพื่อดักไฟล์ธีมจากแอปอื่น
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className={`pill ${helperOnline ? 'ok' : ''}`}>
              <i className="dot" />
              {helperOnline ? `Helper ออนไลน์ (:${status?.httpPort || 8080})` : 'Helper ออฟไลน์'}
            </span>
            <button className="btn" disabled={!helperOnline} onClick={handleOpenFolder}>เปิดโฟลเดอร์ไฟล์</button>
            <button className="btn btn-blue" onClick={pollAll}>รีเฟรช</button>
          </div>
        </div>

        {!helperOnline && (
          <div className="fb-offline-banner">
            <div className="fb-offline-copy">
              <b>เบราว์เซอร์ไม่สามารถปล่อย Wi-Fi หรือเปิดพอร์ต 192.168.3.1:8080 ได้โดยตรง — รัน Helper บน PC นี้เพื่อควบคุมสด</b>
              <small>เปิด PowerShell ในโฟลเดอร์ <code>D:\Zontes368GV2\initial-zontes-smart</code> แล้ววางคำสั่งด้านขวา (ถ้าต้องการปล่อย Hotspot + ผูก IP 192.168.3.1 + พอร์ต 23 ให้เปิดแบบ Run as Administrator)</small>
            </div>
            <div className="fb-offline-cmds">
              <div className="cmd-copy-row">
                <code>{cmdNormal}</code>
                <button className="btn-copy-xs" onClick={() => copyText(cmdNormal, 'คำสั่งโหมดทั่วไป')}>คัดลอก</button>
              </div>
              <div className="cmd-copy-row">
                <code>{cmdAdmin}</code>
                <button className="btn-copy-xs" onClick={() => copyText(cmdAdmin, 'คำสั่งโหมด Admin')}>คัดลอก</button>
              </div>
            </div>
          </div>
        )}

        <div className="fb-grid">
          {/* LEFT COLUMN: Controls */}
          <div className="fb-col">
            {/* Hotspot Card */}
            <section className="step-card">
              <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="step-num">AP</span>
                  <div>
                    <h3>ปล่อย Wi-Fi จำลอง (Windows Hotspot)</h3>
                    <p>ชื่อเริ่มต้น <code>ZT_5258656bn</code> · รองรับผูก IP <code>192.168.3.1</code></p>
                  </div>
                </div>
                <span className={`pill ${status?.hotspot?.active ? 'ok' : ''}`}>
                  <i className="dot" />
                  {status?.hotspot?.active ? 'กำลังปล่อย' : 'ปิดอยู่'}
                </span>
              </div>

              <div className="fb-form-grid">
                <label className="fb-field">
                  <span>ชื่อ Wi-Fi (SSID)</span>
                  <div className="fb-inline-input">
                    <input type="text" value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="ZT_5258656bn" />
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        const s = randomZtSsid();
                        setSsid(s);
                        setBikeId(s.toUpperCase().replace(/[^A-Z0-9-]/g, '-'));
                      }}
                    >
                      สุ่ม ZT_
                    </button>
                  </div>
                </label>
                <label className="fb-field">
                  <span>รหัสผ่าน Wi-Fi (≥ 8 ตัว)</span>
                  <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="12345678" />
                </label>
              </div>

              <button
                type="button"
                className={`layer-card ${bindIp ? 'on' : ''}`}
                style={{ width: '100%' }}
                onClick={() => setBindIp((v) => !v)}
              >
                <div className="layer-card-text">
                  <b>ผูก IP 192.168.3.1 เพิ่มบน Hotspot อัตโนมัติ</b>
                  <small>ต้องรัน PowerShell ด้วยสิทธิ์ Administrator (ปกติ Windows จะแจก 192.168.137.1)</small>
                </div>
                <span className={`ios-switch ${bindIp ? 'on' : ''}`}><span className="ios-switch-knob" /></span>
              </button>

              <div className="grid2">
                <button className="btn btn-blue" disabled={!helperOnline || busy} onClick={handleHotspotStart}>
                  {busy ? 'กำลังทำงาน…' : 'เปิด Wi-Fi Hotspot'}
                </button>
                <button className="btn btn-orange" disabled={!helperOnline || busy} onClick={handleHotspotStop}>
                  ปิด Hotspot
                </button>
              </div>

              {hsMsg && <div className="fb-msg">{hsMsg}</div>}

              {ethernetConflict && (
                <div className="fb-warn">
                  พบการ์ด Ethernet ใช้ IP วง <code>192.168.3.x</code> อยู่แล้ว หากผูก <code>192.168.3.1</code> บน Hotspot อาจชนกัน — แนะนำถอดสาย LAN หรือปิดการ์ด Ethernet ชั่วคราวตอนดักธีม
                </div>
              )}

              {helperOnline && (
                <div className="fb-ips">
                  <span className="fb-ips-label">IP ที่พร้อมรับพอร์ต :{status?.httpPort || 8080}</span>
                  <div className="fb-ip-chips">
                    <span className={`fb-ip-chip ${status?.has19216831 ? 'ok' : ''}`}>
                      192.168.3.1:{status?.httpPort || 8080} {status?.has19216831 ? '✓' : '(ยังไม่ผูก)'}
                    </span>
                    {(status?.interfaces || []).map((i) => (
                      <span key={`${i.name}-${i.address}`} className={`fb-ip-chip ${i.isHotspotLikely ? 'ok' : ''}`}>
                        {i.address}:{status?.httpPort || 8080} · {i.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Fake Bike /state & Telnet Card */}
            <section className="step-card">
              <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="step-num orange">ZT</span>
                  <div>
                    <h3>ข้อมูลรถจำลอง (<code>/state</code>) &amp; Telnet</h3>
                    <p>ปรับค่าที่รถปลอมจะตอบกลับเมื่อแอปอื่นเข้ามาเช็ก</p>
                  </div>
                </div>
                <span className={`pill ${status?.isAdmin ? 'wasm' : ''}`}>
                  {helperOnline ? (status?.isAdmin ? 'Admin OK' : 'โหมดทั่วไป') : 'Offline'}
                </span>
              </div>

              <div className="fb-state-grid">
                <label className="fb-field">
                  <span>Bike ID (<code>id=</code>)</span>
                  <input type="text" value={bikeId} onChange={(e) => setBikeId(e.target.value)} />
                </label>
                <label className="fb-field">
                  <span>ธีมปัจจุบัน (<code>theme=</code>)</span>
                  <input type="text" value={bikeTheme} onChange={(e) => setBikeTheme(e.target.value)} />
                </label>
                <label className="fb-field">
                  <span>สิทธิ์ (<code>lic=</code>)</span>
                  <select value={bikeLic} onChange={(e) => setBikeLic(e.target.value)}>
                    <option value="unlocked">unlocked</option>
                    <option value="locked">locked</option>
                    <option value="trial">trial</option>
                  </select>
                </label>
                <label className="fb-field">
                  <span>แพ็กเกจ (<code>pkg=</code>)</span>
                  <select value={bikePkg} onChange={(e) => setBikePkg(e.target.value)}>
                    <option value="ALL">ALL</option>
                    <option value="FREE">FREE</option>
                    <option value="PRO">PRO</option>
                  </select>
                </label>
                <label className="fb-field">
                  <span>พื้นที่ว่าง KB (<code>free=</code>)</span>
                  <input type="text" value={bikeFree} onChange={(e) => setBikeFree(e.target.value)} />
                </label>
                <div className="fb-field" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn btn-navy btn-block" disabled={!helperOnline || busy} onClick={handleSaveState}>
                    บันทึกค่า /state
                  </button>
                </div>
              </div>

              <button
                type="button"
                className={`layer-card ${status?.telnetRunning ? 'on' : ''}`}
                style={{ width: '100%' }}
                disabled={!helperOnline || busy}
                onClick={handleToggleTelnet}
              >
                <div className="layer-card-text">
                  <b>เปิดรับ Telnet จำลอง (Port 23)</b>
                  <small>
                    {status?.telnetRunning
                      ? 'กำลังดักคำสั่งที่พอร์ต 23 (บันทึก session ลง captured_themes/)'
                      : status?.telnetError || 'สำหรับดักแอปที่ติดตั้งผ่าน Telnet 192.168.3.1:23 (ต้องใช้สิทธิ์ Admin)'}
                  </small>
                </div>
                <span className={`ios-switch ${status?.telnetRunning ? 'on' : ''}`}><span className="ios-switch-knob" /></span>
              </button>
            </section>
          </div>

          {/* RIGHT COLUMN: Live Capture Inspector */}
          <section className="step-card fb-right">
            <div className="fb-tabs-bar">
              <div className="install-subtabs" style={{ marginBottom: 0, flex: 1 }}>
                <button className={activeTab === 'logs' ? 'on' : ''} onClick={() => setActiveTab('logs')}>
                  คำขอสด ({logs.length})
                </button>
                <button className={activeTab === 'files' ? 'on' : ''} onClick={() => setActiveTab('files')}>
                  ไฟล์ที่ดักได้ ({files.length})
                </button>
                <button className={activeTab === 'guide' ? 'on' : ''} onClick={() => setActiveTab('guide')}>
                  วิธีใช้งาน
                </button>
              </div>
              {activeTab === 'logs' && (
                <button className="btn" style={{ minHeight: 36, padding: '4px 12px' }} disabled={!helperOnline || !logs.length} onClick={handleClearLogs}>
                  ล้าง Log
                </button>
              )}
            </div>

            {activeTab === 'logs' && (
              <div className="fb-stream-wrap">
                {logs.length === 0 ? (
                  <div className="fb-empty">
                    <b>รอรับคำขอจากแอปอื่น…</b>
                    <small>เมื่อมือถือต่อ Wi-Fi <code>{ssid}</code> แล้วกดติดตั้งธีม รายการ GET / POST / Telnet จะเด้งขึ้นที่นี่แบบสดๆ</small>
                  </div>
                ) : (
                  <div className="fb-log-list">
                    {logs.map((l) => (
                      <button
                        type="button"
                        key={l.id}
                        className={`fb-log-row ${selectedLogId === l.id ? 'on' : ''}`}
                        onClick={() => setSelectedLogId(selectedLogId === l.id ? null : l.id)}
                      >
                        <span className={`fb-method ${l.method.toLowerCase()}`}>{l.method}</span>
                        <span className="fb-log-url">{l.url}</span>
                        <span className="fb-log-meta">
                          {l.bodyLen > 0 ? fmtBytes(l.bodyLen) : l.clientIp} · {fmtTime(l.ts)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {selectedLog && (
                  <div className="fb-detail">
                    <div className="fb-detail-head">
                      <b>[{selectedLog.method}] {selectedLog.url}</b>
                      <small>จาก {selectedLog.clientIp} · {fmtBytes(selectedLog.bodyLen)}</small>
                    </div>
                    {selectedLog.savedFiles?.length > 0 && (
                      <div className="fb-saved-chip-row">
                        {selectedLog.savedFiles.map((fn) => (
                          <button
                            type="button"
                            key={fn}
                            className="btn-copy-xs"
                            onClick={() => { setActiveTab('files'); handlePreviewFile(fn); }}
                          >
                            ไฟล์: {fn}
                          </button>
                        ))}
                      </div>
                    )}
                    <pre className="fb-pre">
                      {`HEADERS:\n${JSON.stringify(selectedLog.headers || {}, null, 2)}${selectedLog.bodyPreview ? `\n\nBODY PREVIEW:\n${selectedLog.bodyPreview}` : ''}`}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'files' && (
              <div className="fb-stream-wrap">
                {files.length === 0 ? (
                  <div className="fb-empty">
                    <b>ยังไม่มีไฟล์ธีมที่ถูกส่งเข้ามา</b>
                    <small>ไฟล์จะถูกบันทึกอัตโนมัติที่ <code>{status?.captureDir || 'D:\\Zontes368GV2\\captured_themes'}</code></small>
                  </div>
                ) : (
                  <div className="fb-file-list">
                    {files.map((f) => (
                      <div key={f.fileName} className="fb-file-row">
                        <div className="fb-file-info">
                          <span className="fb-fmt-badge">{f.format}</span>
                          <div style={{ minWidth: 0 }}>
                            <b title={f.fileName}>{f.originalName || f.fileName}</b>
                            <small>
                              {fmtBytes(f.size)} · {f.method || 'FILE'} {f.url || ''} · sha256: {f.sha256 ? f.sha256.slice(0, 10) : '-'}
                            </small>
                          </div>
                        </div>
                        <div className="fb-file-actions">
                          <button className="btn-copy-xs" onClick={() => handlePreviewFile(f.fileName)}>ดู</button>
                          <a className="btn-copy-xs" href={`${CONTROL_BASE}/control/files/${encodeURIComponent(f.fileName)}`} download>โหลด</a>
                          <button className="btn-copy-xs danger" onClick={() => handleDeleteFile(f.fileName)}>ลบ</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {previewData && (
                  <div className="fb-detail">
                    <div className="fb-detail-head">
                      <b>ตัวอย่าง: {previewData.fileName}</b>
                      <button className="btn-copy-xs" onClick={() => setPreviewData(null)}>ปิด</button>
                    </div>
                    <pre className="fb-pre">{previewData.textPreview || previewData.hexPreview}</pre>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'guide' && (
              <div className="fb-guide">
                <ol>
                  <li>
                    <b>รัน Helper ด้วยสิทธิ์ Administrator</b> (เพื่อให้เปิด Wi-Fi Hotspot ชื่อ <code>ZT_*</code>, ผูก IP <code>192.168.3.1</code> และเปิดพอร์ต <code>23</code> ได้):
                    <div className="cmd-copy-row">
                      <code>{cmdAdmin}</code>
                      <button className="btn-copy-xs" onClick={() => copyText(cmdAdmin, 'คำสั่ง')}>คัดลอก</button>
                    </div>
                  </li>
                  <li>
                    <b>ตั้งชื่อ Wi-Fi เป็น <code>ZT_5258656bn</code></b> (หรือกดสุ่มชื่อ <code>ZT_</code>) แล้วกดปุ่ม <b>เปิด Wi-Fi Hotspot</b>
                  </li>
                  <li>
                    <b>เชื่อมมือถือเข้ากับ Wi-Fi <code>{ssid}</code></b> (รหัส <code>{password}</code>) แล้วเปิดแอปที่ต้องการทดสอบติดตั้งธีม
                  </li>
                  <li>
                    <b>ดูผลสดในแท็บ "คำขอสด" และ "ไฟล์ที่ดักได้"</b> — ทุกไฟล์ `.tar`, `.gz`, `.zip`, `.png`, `.raw` หรือคำสั่ง Telnet ที่แอปส่งมาจะถูกเก็บไว้ใน <code>D:\Zontes368GV2\captured_themes\</code> ทันที
                  </li>
                </ol>
                <div className="fb-warn" style={{ marginTop: 8 }}>
                  หมายเหตุ: หน้าเว็บนี้ทำหน้าที่เป็นแผงควบคุมระยะไกลไปยังเครื่อง Helper บน PC ของคุณ (`127.0.0.1:8090`) เท่านั้น เพื่อความปลอดภัยของเบราว์เซอร์ เว็บเปล่าๆ บนอินเทอร์เน็ตไม่สามารถปล่อย Wi-Fi ได้เอง
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
