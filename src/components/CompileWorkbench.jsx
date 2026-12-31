import React, { useEffect, useState } from 'react';

const REPO = 'KeeXLab-TH/Initial-Zontes-SMART';
const MAC_URL_KEY = 'izs_mac_builder_url';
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

export default function CompileWorkbench({ onNotify }) {
  const [macUrl, setMacUrl] = useState(() => {
    try { return localStorage.getItem(MAC_URL_KEY) || 'http://192.168.1.50:9090'; } catch { return 'http://192.168.1.50:9090'; }
  });
  const [macStatus, setMacStatus] = useState({ ok: false, text: 'ยังไม่เชื่อมต่อ MacBook', stage: '' });
  const [version, setVersion] = useState('v1.4.1');
  const [notes, setNotes] = useState('อัปเดตและคอมไพล์จาก MacBook');
  const [target, setTarget] = useState('all'); // 'all' | 'ipa' | 'ota'
  const [building, setBuilding] = useState(false);
  const [macLog, setMacLog] = useState('พร้อมสั่งคอมไพล์บน MacBook และอัปโหลดเข้า GitHub Release...');

  // GitHub Actions live monitor
  const [ghToken, setGhToken] = useState(() => {
    try { return localStorage.getItem(GH_TOKEN_KEY) || ''; } catch { return ''; }
  });
  const [showToken, setShowToken] = useState(false);
  const [runs, setRuns] = useState([]);
  const [runsLoading, setRunsLoading] = useState(false);
  const [runsErr, setRunsErr] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [expandedRunId, setExpandedRunId] = useState(null);
  const [jobsByRun, setJobsByRun] = useState({});
  const [loadingJobsId, setLoadingJobsId] = useState(null);

  function saveMacUrl(v) {
    setMacUrl(v);
    try { localStorage.setItem(MAC_URL_KEY, v); } catch {}
  }

  function saveGhToken(v) {
    setGhToken(v);
    try { localStorage.setItem(GH_TOKEN_KEY, v); } catch {}
  }

  function ghHeaders() {
    const h = { Accept: 'application/vnd.github+json' };
    if (ghToken.trim()) h.Authorization = `Bearer ${ghToken.trim()}`;
    return h;
  }

  function logLine(msg) {
    const ts = new Date().toLocaleTimeString('th-TH', { hour12: false });
    setMacLog((p) => `${p}\n[${ts}] ${msg}`);
  }

  async function pingMacBook(silent = false) {
    const base = macUrl.replace(/\/+$/, '');
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch(`${base}/status`, { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(tm);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json().catch(() => ({}));
      setMacStatus({ ok: true, text: `ออนไลน์ · ${j.host || 'MacBook'}`, stage: j.stage || '' });
      if (!silent) {
        logLine(`✓ MacBook พร้อม (${j.xcode || 'Xcode'})`);
        onNotify?.('เชื่อมต่อ MacBook แล้ว');
      }
    } catch {
      setMacStatus({ ok: false, text: 'ออฟไลน์', stage: '' });
      if (!silent) {
        logLine(`⚠ ติดต่อ ${base} ไม่ได้ — รันบน MacBook: node scripts/mac_build_server.js`);
        onNotify?.('ยังไม่พบ MacBook Build Server', 'warn');
      }
    }
  }

  async function startMacRelease() {
    const cleanVer = version.trim().startsWith('v') ? version.trim() : `v${version.trim()}`;
    if (!/^v\d+\.\d+\.\d+/.test(cleanVer)) {
      onNotify?.('กรุณาใส่เวอร์ชัน เช่น v1.4.1', 'warn');
      return;
    }
    setVersion(cleanVer);
    const base = macUrl.replace(/\/+$/, '');
    setBuilding(true);
    logLine(`→ สั่ง MacBook คอมไพล์ (${target.toUpperCase()}) และส่งขึ้น Release ${cleanVer}...`);
    try {
      const r = await fetch(`${base}/release`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: cleanVer, notes: notes.trim(), target }),
      });
      const txt = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt}`);
      logLine(`✓ ส่งเข้า GitHub Release ${cleanVer} สำเร็จ!\n${txt.trim()}`);
      onNotify?.(`ปล่อย Release ${cleanVer} เรียบร้อย`);
      loadActions();
    } catch (e) {
      logLine(`✕ เกิดข้อผิดพลาด: ${e.message}`);
      onNotify?.('คอมไพล์ไม่สำเร็จ ดูรายละเอียดใน Log', 'warn');
    }
    setBuilding(false);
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
    if (!autoRefresh) return undefined;
    const id = setInterval(() => loadActions(true), 15000);
    return () => clearInterval(id);
  }, [autoRefresh, ghToken]);

  return (
    <main className="page">
      {/* ===== CLEAN HEADER ===== */}
      <div className="page-head">
        <div>
          <h1>ศูนย์คอมไพล์ &amp; GitHub Actions (Admin)</h1>
          <p>ใช้ MacBook เป็นตัวกลางคอมไพล์ขึ้น GitHub Release พร้อมติดตามสถานะและ Error ของทุกขั้นตอนแบบสด</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`pill ${macStatus.ok ? 'ok' : ''}`}>
            <i className="dot" />{macStatus.text}
          </span>
          <button className="btn" onClick={() => loadActions(false)} disabled={runsLoading}>
            {runsLoading ? 'กำลังโหลด…' : 'รีเฟรช Actions'}
          </button>
          <a className="btn btn-navy" href={`https://github.com/${REPO}/releases`} target="_blank" rel="noreferrer">
            หน้า Releases
          </a>
        </div>
      </div>

      {/* ===== TOP: MACBOOK BUILD HUB -> GITHUB RELEASE ===== */}
      <section className="card hub-card">
        <div className="hub-grid">
          <div className="hub-form">
            <div className="hub-sec-title">
              <span className="step-num">MAC</span>
              <div>
                <h3>คอมไพล์บน MacBook &amp; ส่งขึ้น Release</h3>
                <p>ไม่ต้องรอคิว macOS ของ GitHub · กดทีเดียวได้ทั้งไฟล์และ Release</p>
              </div>
            </div>

            <div className="hub-row">
              <div className="hub-field">
                <label>IP / URL ของ MacBook</label>
                <div className="installer-ip-row">
                  <input type="text" value={macUrl} onChange={(e) => saveMacUrl(e.target.value)} placeholder="http://192.168.1.50:9090" />
                  <button className="btn" onClick={() => pingMacBook(false)}>เช็ก</button>
                </div>
              </div>
              <div className="hub-field" style={{ maxWidth: 160 }}>
                <label>เวอร์ชัน Release</label>
                <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v1.4.1" />
              </div>
            </div>

            <div className="hub-field">
              <label>รายละเอียดเวอร์ชัน (Release Notes)</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="เช่น แก้กล้องไฟเลี้ยวทุกธีม + อัปเดต UI" />
            </div>

            <div className="hub-target-pills">
              {[
                ['all', 'iOS .ipa + OTA Release'],
                ['ipa', 'เฉพาะ iOS .ipa'],
                ['ota', 'เฉพาะ OTA bundle.zip'],
              ].map(([id, lbl]) => (
                <button key={id} className={`mode-pill ${target === id ? 'on' : ''}`} onClick={() => setTarget(id)}>{lbl}</button>
              ))}
            </div>

            <div className="hub-cta-row">
              <button className="btn btn-blue btn-lg" disabled={building} onClick={startMacRelease}>
                {building ? 'กำลังคอมไพล์และอัปโหลด…' : `คอมไพล์ & ปล่อย Release ${version || ''}`}
              </button>
              <button
                className="btn"
                onClick={() => {
                  navigator.clipboard.writeText('node scripts/mac_build_server.js');
                  onNotify?.('คัดลอกคำสั่งเปิด Server บน MacBook แล้ว');
                }}
              >
                คัดลอกคำสั่ง MacBook
              </button>
            </div>
          </div>

          <div className="hub-log-col">
            <div className="hub-log-head">
              <b>สถานะ / Log จาก MacBook</b>
              {macStatus.stage && <span className="tag-blue">{macStatus.stage}</span>}
            </div>
            <div className="log-box hub-log">{macLog}</div>
            <div className="hub-token-row">
              <button className="link-inline" onClick={() => setShowToken((v) => !v)}>
                {showToken ? 'ซ่อนการตั้งค่า GitHub Token' : 'ตั้งค่า GitHub Token (ไม่บังคับ)'}
              </button>
              {showToken && (
                <input
                  type="password"
                  value={ghToken}
                  onChange={(e) => saveGhToken(e.target.value)}
                  placeholder="ghp_... (เก็บเฉพาะในเครื่องนี้)"
                />
              )}
            </div>
          </div>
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
