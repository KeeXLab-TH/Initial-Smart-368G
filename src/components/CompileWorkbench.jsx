import React, { useEffect, useState } from 'react';

const REPO = 'KeeXLab-TH/Initial-Zontes-SMART';
const GH_TOKEN_KEY = 'izs_gh_pat';

function statusMeta(run) {
  if (run.status === 'completed') {
    if (run.conclusion === 'success') return { label: 'สำเร็จ', cls: 'ok' };
    if (run.conclusion === 'cancelled') return { label: 'ยกเลิก', cls: 'muted' };
    return { label: 'ผิดพลาด', cls: 'err' };
  }
  if (run.status === 'queued' || run.status === 'waiting') {
    return { label: 'รอคิว', cls: 'wait' };
  }
  return { label: 'กำลังรัน', cls: 'run' };
}

function stepSymbol(step) {
  if (step.status !== 'completed') return step.status === 'in_progress' ? '●' : '○';
  if (step.conclusion === 'success') return '✓';
  if (step.conclusion === 'skipped') return '–';
  return '×';
}

function stepCls(step) {
  if (step.status === 'in_progress') return 'run';
  if (step.status !== 'completed') return 'muted';
  if (step.conclusion === 'success') return 'ok';
  if (step.conclusion === 'skipped') return 'muted';
  return 'err';
}

function timeAgo(iso) {
  if (!iso) return '';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diff < 60) return `${diff} วิที่แล้ว`;
  if (diff < 3600) return `${Math.floor(diff / 60)} นาทีที่แล้ว`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ชม.ที่แล้ว`;
  return `${Math.floor(diff / 86400)} วันที่แล้ว`;
}

function parseSemver(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(tag || '').trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function cmpSemver(a, b) {
  const pa = parseSemver(a) || [0, 0, 0];
  const pb = parseSemver(b) || [0, 0, 0];
  return (pa[0] - pb[0]) || (pa[1] - pb[1]) || (pa[2] - pb[2]);
}

function nextPatchVersion(tag) {
  const p = parseSemver(tag);
  if (!p) return 'v1.4.1';
  return `v${p[0]}.${p[1]}.${p[2] + 1}`;
}

export default function CompileWorkbench({ onNotify }) {
  const [releases, setReleases] = useState([]);
  const [versionAutoHint, setVersionAutoHint] = useState('');
  const [ghToken, setGhToken] = useState(() => {
    try { return localStorage.getItem(GH_TOKEN_KEY) || ''; } catch { return ''; }
  });
  const [tokenSaved, setTokenSaved] = useState(() => {
    try { return Boolean(localStorage.getItem(GH_TOKEN_KEY)); } catch { return false; }
  });
  const [showToken, setShowToken] = useState(false);
  const [version, setVersion] = useState('v1.4.1');
  const [notes, setNotes] = useState('บิลด์จาก MacBook Air M1');
  const [runnerMode, setRunnerMode] = useState('self-hosted'); // 'self-hosted' | 'github'
  const [dispatching, setDispatching] = useState(false);
  const [dispatchLog, setDispatchLog] = useState('ใส่ GitHub Token แล้วเลือก MacBook Air M1 เพื่อสั่งบิลด์ได้จากทุกที่ทั่วโลก (ไม่ต้องวง LAN)...');

  // MacBook Self-Hosted Runners status (from GitHub API) + optional heartbeat telemetry
  const [runners, setRunners] = useState([]);
  const [runnerErr, setRunnerErr] = useState('');
  const [macTele, setMacTele] = useState(null);

  // GitHub Actions live monitor
  const [runs, setRuns] = useState([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsErr, setRunsErr] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [expandedRunId, setExpandedRunId] = useState(null);
  const [jobsByRun, setJobsByRun] = useState({});
  const [loadingJobsId, setLoadingJobsId] = useState(null);

  function saveGhToken(v) {
    setGhToken(v);
    setTokenSaved(false);
    try {
      if (v.trim()) localStorage.setItem(GH_TOKEN_KEY, v.trim());
      else localStorage.removeItem(GH_TOKEN_KEY);
    } catch {}
  }

  function handleSaveTokenClick() {
    const clean = ghToken.trim();
    if (!clean) {
      onNotify?.('กรุณาวาง GitHub Token ก่อนกดบันทึก', 'warn');
      return;
    }
    try { localStorage.setItem(GH_TOKEN_KEY, clean); } catch {}
    setGhToken(clean);
    setTokenSaved(true);
    onNotify?.('บันทึก GitHub Token ไว้ในเครื่องนี้แล้ว');
    loadActions(false);
    loadRunners();
  }

  function handleClearToken() {
    try { localStorage.removeItem(GH_TOKEN_KEY); } catch {}
    setGhToken('');
    setTokenSaved(false);
    setRunners([]);
    onNotify?.('ลบ GitHub Token ออกจากเครื่องนี้แล้ว');
  }

  function ghHeaders() {
    const h = { Accept: 'application/vnd.github+json' };
    if (ghToken.trim()) h.Authorization = `Bearer ${ghToken.trim()}`;
    return h;
  }

  function logLine(msg) {
    const ts = new Date().toLocaleTimeString('th-TH', { hour12: false });
    setDispatchLog((p) => `${p}\n[${ts}] ${msg}`);
  }

  async function loadRunners() {
    // Always pull latest MacBook telemetry via public GitHub REST API (CORS-free, works even without PAT!)
    try {
      const tr = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/runner-status`, {
        headers: ghHeaders(),
        cache: 'no-store',
      });
      if (tr.ok) {
        const rel = await tr.json();
        const bodyText = (rel.body || '').trim();
        if (bodyText.startsWith('{')) {
          setMacTele(JSON.parse(bodyText));
        }
      }
    } catch {}

    // Pull published Releases (only real versions with .ipa) for PC download & safe auto-increment
    try {
      const rr = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, {
        headers: ghHeaders(),
        cache: 'no-store',
      });
      if (rr.ok) {
        const list = await rr.json();
        const valid = (Array.isArray(list) ? list : [])
          .filter((rel) => !rel.prerelease && parseSemver(rel.tag_name) && (rel.assets || []).some((a) => /\.ipa$/i.test(a.name)))
          .sort((a, b) => cmpSemver(b.tag_name, a.tag_name));
        setReleases(valid);
        if (valid.length > 0) {
          const latestTag = valid[0].tag_name;
          const suggested = nextPatchVersion(latestTag);
          setVersion((cur) => {
            // Auto-bump ONLY when current field is already published or older than latest
            if (!parseSemver(cur) || cmpSemver(cur, latestTag) <= 0) return suggested;
            return cur;
          });
          setVersionAutoHint(`เวอร์ชันล่าสุดที่ผ่านและมี .ipa: ${latestTag} → ถัดไปแนะนำ ${suggested}`);
        }
      }
    } catch {}

    // Runner busy/idle API requires PAT
    if (!ghToken.trim()) {
      setRunners([]);
      setRunnerErr('');
      return;
    }
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runners`, {
        headers: ghHeaders(),
        cache: 'no-store',
      });
      if (!r.ok) {
        setRunnerErr(r.status === 403 ? 'Token ต้องมีสิทธิ์ repo / Actions' : `เช็ก Runner ไม่ได้ (HTTP ${r.status})`);
        return;
      }
      const data = await r.json();
      setRunnerErr('');
      setRunners(data.runners || []);
    } catch (e) {
      setRunnerErr(e.message);
    }
  }

  async function loadActions(quiet = false) {
    if (!quiet) setRunsLoading(true);
    setRunsErr('');
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runs?per_page=10`, {
        headers: ghHeaders(),
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(`GitHub API HTTP ${r.status}`);
      const data = await r.json();
      setRuns(data.workflow_runs || []);
    } catch (e) {
      setRunsErr(e.message || 'ดึงรายการ Actions ไม่ได้');
    }
    setRunsLoading(false);
  }

  async function triggerBuild() {
    if (!ghToken.trim()) {
      onNotify?.('กรุณาใส่ GitHub Token (PAT) ก่อนสั่งบิลด์', 'warn');
      setShowToken(true);
      return;
    }
    const cleanVer = version.trim().startsWith('v') ? version.trim() : `v${version.trim()}`;
    if (!/^v\d+\.\d+\.\d+/.test(cleanVer)) {
      onNotify?.('กรุณาใส่เวอร์ชัน เช่น v1.4.1', 'warn');
      return;
    }
    setVersion(cleanVer);
    // Guard: prevent overwriting an already-published version that exists with .ipa
    const alreadyExists = releases.some((rel) => rel.tag_name === cleanVer);
    if (alreadyExists) {
      const nextVer = releases.length > 0 ? nextPatchVersion(releases[0].tag_name) : nextPatchVersion(cleanVer);
      setVersion(nextVer);
      onNotify?.(`${cleanVer} บิลด์ผ่านมีอยู่ใน Releases แล้ว · เปลี่ยนเป็น ${nextVer} ให้`, 'warn');
      logLine(`⚠ ${cleanVer} มีไฟล์ .ipa ใน Releases แล้ว — สลับเวอร์ชันเป็น ${nextVer} อัตโนมัติ (กดสั่งบิลด์อีกครั้งได้เลย)`);
      return;
    }
    // Guard: if jumping more than +1 patch ahead of latest completed release, confirm clearly
    if (releases.length > 0) {
      const latestTag = releases[0].tag_name;
      const expectedNext = nextPatchVersion(latestTag);
      const pCur = parseSemver(cleanVer);
      const pLat = parseSemver(latestTag);
      if (pCur && pLat && pCur[0] === pLat[0] && pCur[1] === pLat[1] && pCur[2] > pLat[2] + 1) {
        const prevTag = `v${pCur[0]}.${pCur[1]}.${pCur[2] - 1}`;
        onNotify?.(`ยังไม่พบ ${prevTag} ที่บิลด์ผ่าน · ใช้ ${expectedNext} ก่อน`, 'warn');
        logLine(`⚠ ยังไม่พบ ${prevTag} ที่มี .ipa ใน Releases — แนะนำให้บิลด์ ${expectedNext} ก่อน`);
        setVersion(expectedNext);
        return;
      }
    }
    setDispatching(true);
    logLine(`→ สั่งบิลด์ ${cleanVer} บน ${runnerMode === 'self-hosted' ? 'MacBook Air M1 (Self-Hosted)' : 'GitHub macOS Cloud'}...`);
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/build-ios-ipa.yml/dispatches`, {
        method: 'POST',
        headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ref: 'main',
          inputs: {
            version: cleanVer,
            notes: notes.trim() || `Release ${cleanVer}`,
            runner: runnerMode,
          },
        }),
      });
      if (!r.ok) {
        const errTxt = await r.text();
        throw new Error(`HTTP ${r.status}: ${errTxt}`);
      }
      logLine(`✓ ส่งคำสั่งบิลด์ ${cleanVer} เรียบร้อย! ดูสถานะสดได้ด้านล่าง (เสร็จแล้วจะเข้า Releases ${cleanVer} อัตโนมัติ)`);
      onNotify?.(`เริ่มบิลด์ ${cleanVer} แล้ว`);
      setTimeout(() => loadActions(false), 2500);
    } catch (e) {
      logLine(`✕ สั่งบิลด์ไม่สำเร็จ: ${e.message}`);
      onNotify?.('สั่งบิลด์ไม่สำเร็จ', 'warn');
    }
    setDispatching(false);
  }

  async function toggleRunDetail(run) {
    if (expandedRunId === run.id) {
      setExpandedRunId(null);
      return;
    }
    setExpandedRunId(run.id);
    setLoadingJobsId(run.id);
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runs/${run.id}/jobs`, {
        headers: ghHeaders(),
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      setJobsByRun((prev) => ({ ...prev, [run.id]: data.jobs || [] }));
    } catch (e) {
      setJobsByRun((prev) => ({ ...prev, [run.id]: { error: e.message } }));
    }
    setLoadingJobsId(null);
  }

  useEffect(() => {
    loadActions(false);
    loadRunners();
    if (!autoRefresh) return undefined;
    const id = setInterval(() => {
      loadActions(true);
      loadRunners();
    }, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, ghToken]);

  const onlineMac = runners.find((r) => r.status === 'online');
  const teleFresh = Boolean(macTele?.updatedAt && (Date.now() - new Date(macTele.updatedAt).getTime()) < 180000);
  const macOnline = Boolean(onlineMac) || teleFresh;

  return (
    <main className="page">
      {/* ===== HEADER ===== */}
      <div className="page-head">
        <div>
          <h1>ศูนย์คอมไพล์ &amp; GitHub Actions (Admin)</h1>
          <p>สั่งบิลด์ผ่าน GitHub → ส่งตรงเข้า <b>MacBook Air M1</b> ได้จากทุกที่ทั่วโลก (ไม่ต้องอยู่วง LAN) และอัปเข้า Release อัตโนมัติ</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`pill ${macOnline ? 'ok' : ''}`}>
            <i className="dot" />
            {onlineMac
              ? `MacBook พร้อม (${onlineMac.name})`
              : teleFresh
                ? `MacBook ออนไลน์ (${macTele.host.replace(/\.local$/i, '')})`
                : ghToken ? 'MacBook ออฟไลน์' : 'ยังไม่ได้ใส่ Token'}
          </span>
          <button className="btn" onClick={() => { loadActions(false); loadRunners(); }} disabled={runsLoading}>
            {runsLoading ? 'กำลังโหลด…' : 'รีเฟรช'}
          </button>
          <a className="btn btn-navy" href={`https://github.com/${REPO}/releases`} target="_blank" rel="noreferrer">
            หน้า Releases
          </a>
        </div>
      </div>

      {/* ===== MACBOOK AIR M1 LIVE STATUS CARD ===== */}
      <section className="card mac-status-card">
        <div className="mac-status-head">
          <div className="hub-sec-title">
            <span className={`step-num ${macOnline ? '' : 'orange'}`}>M1</span>
            <div>
              <h3>สถานะเครื่อง MacBook Air M1</h3>
              <p>
                {onlineMac
                  ? `ออนไลน์ · ${onlineMac.name} (${onlineMac.busy ? 'กำลังบิลด์อยู่' : 'ว่างพร้อมรับงาน'})`
                  : teleFresh
                    ? `ออนไลน์ · ${macTele.host} (ส่งสถานะล่าสุด ${timeAgo(macTele.updatedAt)})`
                    : ghToken ? 'ยังออฟไลน์ หรือยังไม่ได้เริ่ม ./svc.sh start' : 'ยังไม่พบข้อมูลล่าสุด (เปิด LaunchAgent บน MacBook)'}
              </p>
            </div>
          </div>
          {macTele && (
            <span className="pill wasm">อัปเดต {timeAgo(macTele.updatedAt)}</span>
          )}
        </div>

        <div className="mac-tele-grid">
          <div className="mac-tele-item"><span>สถานะ Runner</span><b>{onlineMac ? (onlineMac.busy ? 'กำลังทำงาน (Busy)' : 'ออนไลน์ (Idle)') : teleFresh ? 'ออนไลน์ (Heartbeat)' : 'ออฟไลน์'}</b></div>
          <div className="mac-tele-item"><span>ชื่อเครื่อง / ชิป</span><b>{macTele ? `${macTele.host} · ${macTele.chip}` : (onlineMac ? `${onlineMac.os || 'macOS'} · ARM64` : '—')}</b></div>
          <div className="mac-tele-item"><span>Wi-Fi (SSID)</span><b>{macTele?.wifi || '—'}</b></div>
          <div className="mac-tele-item"><span>IP ภายใน (LAN)</span><b>{macTele?.lanIp || '—'}</b></div>
          <div className="mac-tele-item"><span>IP ภายนอก / พิกัด</span><b>{macTele ? `${macTele.publicIp || '—'}${macTele.location ? ` (${macTele.location})` : ''}` : '—'}</b></div>
          <div className="mac-tele-item"><span>MAC Address</span><b>{macTele?.mac || '—'}</b></div>
          <div className="mac-tele-item"><span>ความเร็ว / Ping GitHub</span><b>{macTele ? `${macTele.pingGithub} · Load ${macTele.load1m}` : '—'}</b></div>
          <div className="mac-tele-item"><span>RAM / พื้นที่ว่าง</span><b>{macTele ? `${macTele.ram} · ${macTele.diskFree}` : '—'}</b></div>
        </div>

        <div className="cmd-copy-row" style={{ marginTop: 10 }}>
          <code style={{ fontSize: 11.5 }}>เปิดส่งสถานะ MacBook: node scripts/mac_heartbeat.js --loop</code>
          <button
            type="button"
            className="btn-copy-xs"
            onClick={() => {
              navigator.clipboard.writeText('node scripts/mac_heartbeat.js --loop');
              onNotify?.('คัดลอกคำสั่งส่งสถานะ MacBook แล้ว');
            }}
          >
            คัดลอก
          </button>
        </div>
      </section>

      {/* ===== TOP: TOKEN + VERSION DISPATCH ===== */}
      <section className="card hub-card">
        <div className="hub-grid">
          <div className="hub-form">
            <div className="hub-sec-title">
              <span className="step-num">1</span>
              <div>
                <h3>GitHub Token (PAT)</h3>
                <p>เก็บเฉพาะในเครื่องนี้เท่านั้น · ใช้สั่งบิลด์ &amp; เช็กสถานะ MacBook</p>
              </div>
            </div>
            <div className="installer-ip-row" style={{ flexWrap: 'wrap' }}>
              <input
                type={showToken ? 'text' : 'password'}
                value={ghToken}
                onChange={(e) => saveGhToken(e.target.value)}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx (สิทธิ์ repo + workflow)"
                style={{ minWidth: 200 }}
              />
              <button className="btn btn-blue" onClick={handleSaveTokenClick}>
                {tokenSaved ? '✓ บันทึกแล้ว' : 'บันทึก Token'}
              </button>
              <button className="btn" onClick={() => setShowToken((v) => !v)}>{showToken ? 'ซ่อน' : 'แสดง'}</button>
              {ghToken && (
                <button className="btn" onClick={handleClearToken}>ล้าง</button>
              )}
              <a
                className="btn"
                href="https://github.com/settings/tokens/new?scopes=repo,workflow&description=Initial-Zontes-SMART-Compile"
                target="_blank"
                rel="noreferrer"
              >
                สร้าง Token
              </a>
            </div>
            {runnerErr && <div className="actions-err" style={{ marginBottom: 0 }}>{runnerErr}</div>}

            <div className="hub-sec-title" style={{ marginTop: 6 }}>
              <span className="step-num orange">2</span>
              <div>
                <h3>กำหนดเวอร์ชัน Release &amp; เครื่องบิลด์</h3>
                <p>บิลด์เสร็จไฟล์ `.ipa` จะถูกวางใน GitHub Releases อัตโนมัติ</p>
              </div>
            </div>

            <div className="hub-row">
              <div className="hub-field" style={{ maxWidth: 160 }}>
                <label>เวอร์ชัน Release</label>
                <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v1.4.1" />
              </div>
              <div className="hub-field">
                <label>รายละเอียดเวอร์ชัน (Notes)</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="เช่น แก้กล้องไฟเลี้ยว + อัปเดต UI" />
              </div>
            </div>
            {versionAutoHint && <small className="ver-hint">{versionAutoHint}</small>}

            <div className="grid2">
              <button className={`mode-pill ${runnerMode === 'self-hosted' ? 'on' : ''}`} onClick={() => setRunnerMode('self-hosted')}>
                MacBook Air M1 (Self-Hosted)
              </button>
              <button className={`mode-pill ${runnerMode === 'github' ? 'on' : ''}`} onClick={() => setRunnerMode('github')}>
                GitHub macOS Cloud
              </button>
            </div>

            <button className="btn btn-blue btn-lg btn-block" disabled={dispatching} onClick={triggerBuild}>
              {dispatching ? 'กำลังส่งคำสั่งบิลด์…' : `3) สั่งคอมไพล์ & ปล่อย Release ${version || ''}`}
            </button>
          </div>

          <div className="hub-log-col">
            <div className="hub-log-head">
              <b>สถานะคำสั่ง &amp; วิธีผูก MacBook Air M1</b>
              <a
                className="link-inline"
                href={`https://github.com/${REPO}/settings/actions/runners/new`}
                target="_blank"
                rel="noreferrer"
              >
                เอา Token ผูก MacBook ↗
              </a>
            </div>
            <div className="log-box hub-log">{dispatchLog}</div>
            <div className="mac-mini-guide">
              <b>ขั้นตอนตั้งค่า MacBook Air M1 แบบละเอียด (ทำครั้งเดียวจบ):</b>
              <ol>
                <li>
                  ลง Node 22 &amp; CocoaPods:
                  <div className="cmd-copy-row">
                    <code>brew install node@22 cocoapods</code>
                    <button type="button" className="btn-copy-xs" onClick={() => { navigator.clipboard.writeText('brew install node@22 cocoapods'); onNotify?.('คัดลอกขั้นที่ 1 แล้ว'); }}>คัดลอก</button>
                  </div>
                </li>
                <li>
                  เพิ่ม Node 22 เข้า PATH:
                  <div className="cmd-copy-row">
                    <code>echo &apos;export PATH=&quot;/opt/homebrew/opt/node@22/bin:$PATH&quot;&apos; &gt;&gt; ~/.zshrc &amp;&amp; source ~/.zshrc</code>
                    <button type="button" className="btn-copy-xs" onClick={() => { navigator.clipboard.writeText('echo \'export PATH="/opt/homebrew/opt/node@22/bin:$PATH"\' >> ~/.zshrc && source ~/.zshrc'); onNotify?.('คัดลอกขั้นที่ 2 แล้ว'); }}>คัดลอก</button>
                  </div>
                </li>
                <li>
                  ลง Rust &amp; wasm-pack:
                  <div className="cmd-copy-row">
                    <code>curl --proto &apos;=https&apos; --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y &amp;&amp; source &quot;$HOME/.cargo/env&quot; &amp;&amp; rustup target add wasm32-unknown-unknown &amp;&amp; cargo install wasm-pack</code>
                    <button type="button" className="btn-copy-xs" onClick={() => { navigator.clipboard.writeText('curl --proto \'=https\' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y && source "$HOME/.cargo/env" && rustup target add wasm32-unknown-unknown && cargo install wasm-pack'); onNotify?.('คัดลอกขั้นที่ 3 แล้ว'); }}>คัดลอก</button>
                  </div>
                </li>
                <li>
                  ดาวน์โหลด &amp; แตกไฟล์ Runner (ARM64):
                  <div className="cmd-copy-row">
                    <code>mkdir -p ~/actions-runner &amp;&amp; cd ~/actions-runner &amp;&amp; curl -o runner.tar.gz -L https://github.com/actions/runner/releases/download/v2.338.2/actions-runner-osx-arm64-2.338.2.tar.gz &amp;&amp; tar xzf ./runner.tar.gz</code>
                    <button type="button" className="btn-copy-xs" onClick={() => { navigator.clipboard.writeText('mkdir -p ~/actions-runner && cd ~/actions-runner && curl -o runner.tar.gz -L https://github.com/actions/runner/releases/download/v2.338.2/actions-runner-osx-arm64-2.338.2.tar.gz && tar xzf ./runner.tar.gz'); onNotify?.('คัดลอกขั้นที่ 4 แล้ว'); }}>คัดลอก</button>
                  </div>
                </li>
                <li>
                  กดลิงก์ <b>เอา Token ผูก MacBook ↗</b> เลือก <code>macOS</code> / <code>ARM64</code> แล้วคัดลอกเฉพาะบรรทัด <code>./config.sh --url ... --token ...</code> มารันใน Terminal (กด Enter ผ่านทุกคำถามจนขึ้น <b>Runner successfully added</b>)
                </li>
                <li>
                  เปิดรันพื้นหลังถาวร (ปิด Terminal ได้เลย · แทน <code>./run.sh</code>):
                  <div className="cmd-copy-row">
                    <code>cd ~/actions-runner &amp;&amp; ./svc.sh install &amp;&amp; ./svc.sh start</code>
                    <button type="button" className="btn-copy-xs" onClick={() => { navigator.clipboard.writeText('cd ~/actions-runner && ./svc.sh install && ./svc.sh start'); onNotify?.('คัดลอกขั้นที่ 6 แล้ว'); }}>คัดลอก</button>
                  </div>
                </li>
                <li>
                  (เสริม) ตั้งส่งสถานะ IP / Wi-Fi / MAC / ความเร็วอัตโนมัติตอนเปิดเครื่อง (ไม่ต้องเปิด Terminal ค้าง):
                  <div className="cmd-copy-row">
                    <code>cd ~/izs &amp;&amp; git pull &amp;&amp; gh auth login</code>
                    <button type="button" className="btn-copy-xs" onClick={() => { navigator.clipboard.writeText('git clone https://github.com/KeeXLab-TH/Initial-Zontes-SMART.git ~/izs 2>/dev/null || true; cd ~/izs && git pull && brew install gh 2>/dev/null || true; gh auth login'); onNotify?.('คัดลอกคำสั่งเตรียม gh แล้ว'); }}>คัดลอก</button>
                  </div>
                  <div className="cmd-copy-row">
                    <code>ติดตั้ง LaunchAgent (รันเบื้องหลังทุก 60 วิ)</code>
                    <button type="button" className="btn-copy-xs" onClick={() => {
                      const cmd = `cat > ~/Library/LaunchAgents/com.izs.heartbeat.plist <<EOF\n<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n  <key>Label</key><string>com.izs.heartbeat</string>\n  <key>ProgramArguments</key>\n  <array>\n    <string>/opt/homebrew/opt/node@22/bin/node</string>\n    <string>$HOME/izs/scripts/mac_heartbeat.js</string>\n  </array>\n  <key>EnvironmentVariables</key>\n  <dict><key>PATH</key><string>/opt/homebrew/bin:/opt/homebrew/opt/node@22/bin:/usr/bin:/bin</string></dict>\n  <key>StartInterval</key><integer>60</integer>\n  <key>RunAtLoad</key><true/>\n</dict></plist>\nEOF\nlaunchctl unload ~/Library/LaunchAgents/com.izs.heartbeat.plist 2>/dev/null || true\nlaunchctl load ~/Library/LaunchAgents/com.izs.heartbeat.plist`;
                      navigator.clipboard.writeText(cmd);
                      onNotify?.('คัดลอกคำสั่ง LaunchAgent แล้ว');
                    }}>คัดลอก</button>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* ===== PC-ONLY PUBLISHED IPA DOWNLOADS ===== */}
      <section className="card mac-status-card desktop-only-block">
        <div className="mac-status-head" style={{ marginBottom: 10 }}>
          <div className="hub-sec-title">
            <span className="step-num">IPA</span>
            <div>
              <h3>ดาวน์โหลดแอป iOS (.ipa) ที่บิลด์ผ่านแล้ว (เฉพาะ PC)</h3>
              <p>แสดงเฉพาะเวอร์ชันที่อยู่ใน GitHub Releases จริงและมีไฟล์ .ipa พร้อมติดตั้ง</p>
            </div>
          </div>
          {releases[0] && (() => {
            const ipa = (releases[0].assets || []).find((a) => /\.ipa$/i.test(a.name));
            return ipa ? (
              <a className="btn btn-blue" href={ipa.browser_download_url} target="_blank" rel="noreferrer">
                ดาวน์โหลดล่าสุด ({releases[0].tag_name})
              </a>
            ) : null;
          })()}
        </div>
        <div className="ipa-rel-list">
          {releases.length === 0 && (
            <small style={{ color: 'var(--navy-muted)' }}>กำลังดึงรายการ Releases ที่มีไฟล์ .ipa…</small>
          )}
          {releases.slice(0, 6).map((rel) => {
            const ipa = (rel.assets || []).find((a) => /\.ipa$/i.test(a.name));
            if (!ipa) return null;
            return (
              <div key={rel.id} className="ipa-rel-row">
                <div>
                  <b>{rel.tag_name}</b>
                  <small>{(ipa.size / (1024 * 1024)).toFixed(2)} MB · {timeAgo(rel.published_at)}</small>
                </div>
                <a className="btn btn-sm btn-navy" href={ipa.browser_download_url} target="_blank" rel="noreferrer">
                  ดาวน์โหลด .ipa
                </a>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===== BOTTOM: LIVE GITHUB ACTIONS MONITOR ===== */}
      <section className="card actions-card">
        <div className="actions-head">
          <div>
            <h2>GitHub Actions สด ({runs.length})</h2>
            <p>กดที่รายการใดก็ได้เพื่อดูขั้นตอนย่อย และตำแหน่งที่เกิด Error</p>
          </div>
          <label className="auto-ref-toggle">
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
            รีเฟรชอัตโนมัติ (15 วิ)
          </label>
        </div>

        {runsErr && <div className="actions-err">ไม่สามารถดึงข้อมูลได้: {runsErr}</div>}

        <div className="runs-list">
          {runs.map((run) => {
            const st = statusMeta(run);
            const open = expandedRunId === run.id;
            const jobData = jobsByRun[run.id];
            return (
              <div key={run.id} className={`run-item ${st.cls} ${open ? 'open' : ''}`}>
                <button className="run-summary" onClick={() => toggleRunDetail(run)}>
                  <span className={`run-badge ${st.cls}`}>{st.label}</span>
                  <div className="run-main">
                    <b>{run.name}</b>
                    <small>
                      <code>{run.head_branch}</code> · {run.display_title || run.head_commit?.message || ''}
                    </small>
                  </div>
                  <div className="run-meta">
                    <span>{timeAgo(run.updated_at || run.created_at)}</span>
                    <span className="run-chev">{open ? '▲' : '▼'}</span>
                  </div>
                </button>

                {open && (
                  <div className="run-detail">
                    <div className="run-detail-bar">
                      <span>Run ID: <code>{run.id}</code></span>
                      <a className="btn btn-sm" href={run.html_url} target="_blank" rel="noreferrer">
                        เปิด Log เต็มบน GitHub ↗
                      </a>
                    </div>

                    {loadingJobsId === run.id && <div className="run-loading">กำลังโหลดรายละเอียดขั้นตอน…</div>}

                    {jobData && jobData.error && (
                      <div className="actions-err">โหลดรายละเอียดขั้นตอนไม่สำเร็จ: {jobData.error}</div>
                    )}

                    {Array.isArray(jobData) && jobData.map((job) => (
                      <div key={job.id} className="job-box">
                        <div className="job-head">
                          <b>{job.name}</b>
                          <span className={`run-badge ${job.conclusion === 'success' ? 'ok' : job.conclusion === 'failure' ? 'err' : 'wait'}`}>
                            {job.conclusion || job.status}
                          </span>
                        </div>
                        <div className="steps-grid">
                          {(job.steps || []).map((s) => (
                            <div key={s.number} className={`step-chip ${stepCls(s)}`}>
                              <span className="step-sym">{stepSymbol(s)}</span>
                              <span className="step-name">{s.name}</span>
                            </div>
                          ))}
                        </div>
                        {job.conclusion === 'failure' && (
                          <div className="err-hint">
                            พบ Error ที่ขั้นตอน: <b>{(job.steps || []).find((s) => s.conclusion === 'failure')?.name || 'ไม่ระบุ'}</b>
                            {' · '}
                            <a href={job.html_url || run.html_url} target="_blank" rel="noreferrer">ดูบรรทัดที่ Error บน GitHub ↗</a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
