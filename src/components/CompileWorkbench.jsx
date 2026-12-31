import React, { useEffect, useRef, useState } from 'react';

const STUDIO_OVERLAYS = [
  ['none', 'ไม่มี'],
  ['blue-arc', 'Blue Arc'],
  ['amber-edge', 'Amber Edge'],
  ['sport-frame', 'Sport Frame'],
  ['vignette', 'Vignette'],
];

const QUICK_PALETTES = [
  { name: 'Initial Blue', primary: '#0090F7', accent: '#F78C14', bg: '#0B2545', text: '#FFFFFF' },
  { name: 'Sport Amber', primary: '#F78C14', accent: '#FFFFFF', bg: '#0B2545', text: '#FFFFFF' },
  { name: 'Clean White', primary: '#0B2545', accent: '#0090F7', bg: '#FFFFFF', text: '#0B2545' },
  { name: 'Ice Cyan', primary: '#0090F7', accent: '#FFFFFF', bg: '#07172B', text: '#E6F4FF' },
];

const BUILD_TARGETS = [
  ['ipa', 'iOS .ipa (MacBook Xcode)', 'สร้างไฟล์ InitialZontesSMART.ipa พร้อม AppIcon + BLE + OTA'],
  ['ota', 'OTA Bundle (bundle.zip)', 'บิลด์ dist/ + SHA-256 สำหรับปล่อย Hot Update'],
  ['wasm', 'Rust WASM Engine', 'คอมไพล์ wasm-engine/ เป็น WebAssembly Release'],
  ['web', 'React Web App (vite build)', 'คอมไพล์เว็บแอปพร้อมส่งขึ้น GitHub Pages'],
];

const MAC_URL_KEY = 'izs_mac_builder_url';

export default function CompileWorkbench({ wasm, themeId, mode, onModeChange, onNotify }) {
  // MacBook Build Server state
  const [macUrl, setMacUrl] = useState(() => {
    try { return localStorage.getItem(MAC_URL_KEY) || 'http://127.0.0.1:9090'; } catch { return 'http://127.0.0.1:9090'; }
  });
  const [macStatus, setMacStatus] = useState({ ok: false, text: 'ยังไม่ตรวจสอบ MacBook', host: '' });
  const [buildTarget, setBuildTarget] = useState('ipa');
  const [building, setBuilding] = useState(false);
  const [buildLog, setBuildLog] = useState('พร้อมสั่งคอมไพล์ผ่าน MacBook Build Server หรือคัดลอกคำสั่ง Xcode/OTA...');

  // Studio Background Compiler state (ported from D:\Zontes368GV2\studio\)
  const bgCanvasRef = useRef(null);
  const [srcImg, setSrcImg] = useState(null);
  const [srcName, setSrcName] = useState('');
  const [overlay, setOverlay] = useState('blue-arc');
  const [safeZone, setSafeZone] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [dim, setDim] = useState(32);
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [labelText, setLabelText] = useState('INITIAL 368G');
  const [labelSize, setLabelSize] = useState(40);
  const [palette, setPalette] = useState(QUICK_PALETTES[0]);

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
    setMacStatus({ ok: false, text: 'กำลังเช็ก MacBook…', host: base });
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch(`${base}/status`, { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json().catch(() => ({}));
      setMacStatus({ ok: true, text: `ออนไลน์ · ${j.host || 'MacBook'}`, host: base });
      appendLog(`✓ MacBook พร้อมใช้งาน: ${base} (${j.xcode || 'Xcode ready'})`);
      onNotify?.('เชื่อมต่อ MacBook Build Server แล้ว');
    } catch (e) {
      setMacStatus({ ok: false, text: 'ออฟไลน์ / ยังไม่ได้เปิด Server', host: base });
      appendLog(`⚠ ติดต่อ ${base}/status ไม่ได้: ${e.message}`);
      onNotify?.('ยังไม่พบ MacBook Build Server', 'warn');
    }
  }

  async function triggerRemoteBuild() {
    const base = macUrl.replace(/\/+$/, '');
    setBuilding(true);
    appendLog(`→ ส่งคำสั่งคอมไพล์ "${buildTarget}" ไปยัง ${base}/build`);
    try {
      const r = await fetch(`${base}/build`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: buildTarget, theme: themeId, mode }),
      });
      const txt = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt}`);
      appendLog(`✓ เริ่มคอมไพล์แล้ว:\n${txt.trim()}`);
      onNotify?.(`ส่งงานคอมไพล์ ${buildTarget.toUpperCase()} ไปยัง MacBook แล้ว`);
    } catch (e) {
      appendLog(`✕ ส่งงานไม่สำเร็จ: ${e.message}\n  (สามารถคัดลอกคำสั่งด้านล่างไปรันบน Terminal ของ MacBook ได้ทันที)`);
      onNotify?.('เชื่อมต่อ MacBook ไม่ได้', 'warn');
    }
    setBuilding(false);
  }

  const macCliCommand = buildTarget === 'ipa'
    ? `git pull && wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm && npm run build && npx cap sync ios && xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -sdk iphoneos -derivedDataPath build CODE_SIGNING_ALLOWED=NO build`
    : buildTarget === 'ota'
      ? `git pull && wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm && npx vite build --base=./ && (cd dist && zip -r ../bundle.zip .) && shasum -a 256 bundle.zip`
      : buildTarget === 'wasm'
        ? `wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm`
        : `npm run build`;

  // Render Studio 1280x720 Canvas
  useEffect(() => {
    const cv = bgCanvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = 1280;
    const H = 720;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = palette.bg || '#0B2545';
    ctx.fillRect(0, 0, W, H);

    if (srcImg) {
      ctx.save();
      ctx.filter = `brightness(${bright}%) contrast(${contrast}%) saturate(${saturate}%)`;
      const baseScale = Math.max(W / srcImg.width, H / srcImg.height) * (zoom / 100);
      const dw = srcImg.width * baseScale;
      const dh = srcImg.height * baseScale;
      ctx.drawImage(srcImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, palette.bg);
      grad.addColorStop(1, '#061529');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    if (dim > 0) {
      ctx.fillStyle = `rgba(4, 12, 24, ${dim / 100})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Overlay Pack (from studio/index.html)
    if (overlay === 'blue-arc') {
      ctx.save();
      ctx.strokeStyle = '#0090F7';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 280, Math.PI * 0.75, Math.PI * 2.25);
      ctx.stroke();
      ctx.restore();
    } else if (overlay === 'amber-edge') {
      ctx.save();
      ctx.strokeStyle = '#F78C14';
      ctx.lineWidth = 12;
      ctx.strokeRect(18, 18, W - 36, H - 36);
      ctx.restore();
    } else if (overlay === 'sport-frame') {
      ctx.save();
      ctx.fillStyle = '#F78C14';
      ctx.fillRect(0, 0, W, 14);
      ctx.fillStyle = '#0090F7';
      ctx.fillRect(0, H - 14, W, 14);
      ctx.restore();
    } else if (overlay === 'vignette') {
      const vg = ctx.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 740);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.62)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    if (labelText.trim()) {
      ctx.save();
      ctx.font = `700 ${labelSize}px "Noto Sans Thai", "BarlowCondensed", sans-serif`;
      ctx.fillStyle = palette.text || '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText.trim(), W / 2, H * 0.86);
      ctx.restore();
    }

    if (safeZone) {
      ctx.save();
      ctx.setLineDash([12, 8]);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(64, 52, W - 128, H - 104);
      ctx.restore();
    }
  }, [srcImg, overlay, safeZone, zoom, dim, bright, contrast, saturate, labelText, labelSize, palette]);

  function onPickStudioImage(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setSrcName(f.name);
    const im = new Image();
    im.onload = () => setSrcImg(im);
    im.src = URL.createObjectURL(f);
  }

  function exportStudioRaw() {
    const cv = bgCanvasRef.current;
    if (!cv) return;
    if (!wasm || typeof wasm.rgba_to_rgb565_dither !== 'function') {
      onNotify?.('Rust WASM ยังโหลดไม่เสร็จ', 'warn');
      return;
    }
    const ctx = cv.getContext('2d');
    const raw = wasm.rgba_to_rgb565_dither(ctx.getImageData(0, 0, 1280, 720).data, 1280, 720);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/octet-stream' }));
    a.download = `studio_${themeId}_${mode === 's' ? 'sport' : 'tour'}.raw`;
    a.click();
    appendLog(`✓ Export .raw สำเร็จ (${raw.length.toLocaleString()} bytes)`);
    onNotify?.('ส่งออกไฟล์ .raw (RGB565) แล้ว');
  }

  function exportStudioPng() {
    const cv = bgCanvasRef.current;
    if (!cv) return;
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = `studio_${themeId}_${mode === 's' ? 'sport' : 'tour'}.png`;
    a.click();
    onNotify?.('ส่งออกไฟล์ .png แล้ว');
  }

  function exportPaletteTxt() {
    const body = [
      `# Initial Zontes SMART - Studio Color Preset`,
      `theme=${themeId}`,
      `mode=${mode === 's' ? 'sport' : 'tour'}`,
      `primary=${palette.primary}`,
      `accent=${palette.accent}`,
      `bg=${palette.bg}`,
      `text=${palette.text}`,
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }));
    a.download = `palette_${themeId}.txt`;
    a.click();
    onNotify?.('ดาวน์โหลดไฟล์สี .txt แล้ว');
  }

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>คอมไพล์โปรแกรม &amp; Studio (Desktop Admin)</h1>
          <p>URL: <code>/compile</code> · เชื่อมต่อ MacBook Build Server และรวมเครื่องมือสร้างพื้นหลัง/สีจากโฟลเดอร์ <code>studio/</code></p>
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
            ดู GitHub Actions
          </a>
        </div>
      </div>

      {/* ===== MACBOOK BUILD SERVER PANEL ===== */}
      <div className="compile-grid">
        <section className="card">
          <div className="step-head">
            <span className="step-num">MAC</span>
            <div>
              <h3>MacBook Build Server</h3>
              <p>สั่งคอมไพล์ `.ipa`, `OTA bundle.zip` หรือ `Rust WASM` ไปยังเครื่อง MacBook ที่เปิดไว้</p>
            </div>
          </div>

          <div className="installer-ip-row" style={{ marginTop: 14 }}>
            <input
              type="text"
              value={macUrl}
              onChange={(e) => saveMacUrl(e.target.value)}
              placeholder="http://192.168.1.50:9090"
            />
            <button className="btn" onClick={pingMacBook}>เช็กสถานะ</button>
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

          <div className="grid2" style={{ marginTop: 12 }}>
            <button className="btn btn-blue" disabled={building} onClick={triggerRemoteBuild}>
              {building ? 'กำลังส่งงาน…' : 'สั่งคอมไพล์บน MacBook'}
            </button>
            <button
              className="btn"
              onClick={() => {
                navigator.clipboard.writeText(macCliCommand);
                onNotify?.('คัดลอกคำสั่งคอมไพล์แล้ว');
              }}
            >
              คัดลอกคำสั่ง Terminal
            </button>
          </div>
        </section>

        <section className="card">
          <div className="step-head" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span className="step-num orange">LOG</span>
              <div>
                <h3>Build Console &amp; คำสั่งด่วน</h3>
                <p>แสดงผลตอบกลับจาก MacBook หรือรันคำสั่งนี้ใน Terminal</p>
              </div>
            </div>
          </div>
          <div className="log-box" style={{ marginTop: 12 }}>{buildLog}</div>
          <div className="sec" style={{ marginTop: 12 }}>
            <h3>คำสั่งสำหรับ MacBook ({buildTarget.toUpperCase()})</h3>
            <textarea readOnly rows={3} value={macCliCommand} style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12 }} />
          </div>
        </section>
      </div>

      {/* ===== STUDIO BACKGROUND & COLOR WORKBENCH (from D:\Zontes368GV2\studio) ===== */}
      <div className="compile-studio-wrap">
        <div className="page-head" style={{ marginBottom: 14 }}>
          <div>
            <h2>Background &amp; Color Studio (1280×720 RGB565)</h2>
            <p>ดึงฟังก์ชันแต่งพื้นหลัง, Overlay Pack, Safe Zone และชุดสีจาก <code>studio/</code> มาใช้งานได้บนหน้าคอมพิวเตอร์ทันที</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className={`btn btn-tour ${mode === 't' ? 'active' : ''}`} onClick={() => onModeChange('t')}>TOUR</button>
            <button className={`btn btn-sport ${mode === 's' ? 'active' : ''}`} onClick={() => onModeChange('s')}>SPORT</button>
          </div>
        </div>

        <div className="studio-grid">
          <section className="card">
            <div className="tft-frame">
              <canvas ref={bgCanvasRef} width={1280} height={720} />
            </div>
            <div className="cam-quick-bar" style={{ marginTop: 12 }}>
              <label className="btn btn-blue" style={{ cursor: 'pointer' }}>
                เลือกรูป ({srcName ? 'เปลี่ยน' : 'อัปโหลด'})
                <input type="file" accept="image/*" hidden onChange={onPickStudioImage} />
              </label>
              <button className={`btn ${safeZone ? 'btn-navy' : ''}`} onClick={() => setSafeZone((v) => !v)}>Safe Zone</button>
              <button className="btn btn-orange" onClick={exportStudioRaw}>Export .raw (WASM)</button>
              <button className="btn" onClick={exportStudioPng}>Export .png</button>
            </div>
          </section>

          <aside className="card">
            <div className="sec">
              <h3>Overlay Pack</h3>
              <div className="chip-bar">
                {STUDIO_OVERLAYS.map(([id, label]) => (
                  <button key={id} className={`chip ${overlay === id ? 'on' : ''}`} onClick={() => setOverlay(id)}>{label}</button>
                ))}
              </div>
            </div>

            <div className="sec">
              <h3>Quick Palettes</h3>
              <div className="grid2">
                {QUICK_PALETTES.map((p) => (
                  <button
                    key={p.name}
                    className={`btn ${palette.name === p.name ? 'btn-blue' : ''}`}
                    style={{ minHeight: 36, fontSize: 12 }}
                    onClick={() => setPalette(p)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <button className="btn btn-block" style={{ marginTop: 8, minHeight: 36, fontSize: 12 }} onClick={exportPaletteTxt}>
                Export สี (.txt)
              </button>
            </div>

            <div className="sec">
              <h3>ปรับภาพ &amp; ข้อความ</h3>
              {[
                ['ซูมภาพ', zoom, setZoom, 100, 250, `${zoom}%`],
                ['ความมืดทับภาพ', dim, setDim, 0, 80, `${dim}%`],
                ['ความสว่าง', bright, setBright, 50, 160, `${bright}%`],
                ['คอนทราสต์', contrast, setContrast, 50, 160, `${contrast}%`],
                ['ความสดสี', saturate, setSaturate, 0, 200, `${saturate}%`],
                ['ขนาดข้อความ', labelSize, setLabelSize, 20, 88, `${labelSize}px`],
              ].map(([lbl, val, fn, min, max, show]) => (
                <div className="slider-row" key={lbl}>
                  <div className="slider-head"><span>{lbl}</span><b>{show}</b></div>
                  <input type="range" min={min} max={max} value={val} onChange={(e) => fn(Number(e.target.value))} />
                </div>
              ))}
              <input
                type="text"
                value={labelText}
                onChange={(e) => setLabelText(e.target.value)}
                placeholder="เช่น INITIAL 368G · YOUR NAME"
                style={{ marginTop: 6 }}
              />
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
