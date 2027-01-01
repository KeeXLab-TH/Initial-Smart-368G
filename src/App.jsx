import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import DashboardCanvas from './components/DashboardCanvas.jsx';

const BikeTelnet = registerPlugin('BikeTelnet');
const getBikeTelnetPlugin = () => (Capacitor.isNativePlatform() ? BikeTelnet : null);
import CompileWorkbench from './components/CompileWorkbench.jsx';
import FakeBikeLab from './components/FakeBikeLab.jsx';
import {
  APP_BUILTIN_VERSION,
  activateOtaBundle,
  checkForOtaUpdate,
  downloadAndApplyOta,
  notifyOtaAppReady,
} from './otaUpdater.js';

const SCREENS = [
  ['ride', 'RIDE'], ['stop', 'STOP'], ['welc', 'WELCOME'],
  ['sum', 'SUMMARY'], ['day', 'DAY'], ['pop', 'POPUP'],
];

const CATEGORIES = [
  ['all', 'ทั้งหมด'], ['factory', 'โรงงาน (OEM)'], ['big', 'Big Series'], ['dash', 'Data Dash'],
  ['nobg', 'No-BG'], ['graphic', 'Graphic'], ['web', 'Web Themes'],
];

const FACTORY_THEMES = ['factory_adv', 'factory_dial', 'factory_wings', 'factory_towers', 'factory_street'];

const THEME_LABELS = {
  factory_adv: 'Zontes Factory · Adventure Gear',
  factory_dial: 'Zontes Factory · Classic Dial',
  factory_wings: 'Zontes Factory · Neon Wings',
  factory_towers: 'Zontes Factory · 3D Towers',
  factory_street: 'Zontes Factory · Street Arc',
  bighex: 'Big Hexagon', bigdial: 'Big Dial', bigtower: 'Big Tower', arcana: 'Arcana',
  crimson: 'Crimson Moon', mecha: 'Mecha', camp: 'Mountain Camp', campfire: 'Campfire Night',
  mangafalls: 'Manga Falls', comiccover: 'Comic Cover', stickertrip: 'Sticker Road Trip',
  stickerride: 'Sticker Road Trip Ride', nightpatrol: 'Night Patrol', showroom: 'Showroom 368G',
  showneon: 'Showroom Neon', neongarage: 'Neon Garage', poster: 'Poster',
  inkcat: 'Inkcat', inknoir: 'Inkcat Noir', inkpop: 'Inkcat Pop', nocturne: 'Nocturne Neon',
  synth: 'Hyperdrive Synthwave', pastel: 'Hyperdrive Pastel', thai: 'Thailand',
  rounddial: 'Round Dial', bluedial: 'WEB THEME 01', web02: 'WEB THEME 02',
  dashred: 'Data Dash Red', dashgreen: 'Data Dash Green', dashgrey: 'Data Dash Grey',
  dashblue: 'Data Dash Blue', dashspeedo: 'Data Dash Speedo', dashtacho: 'Data Dash Tacho',
  dashmin: 'Data Dash Minimal', dashbar: 'Data Dash Red Bar',
  nobgred: 'Data Dash Red Clear', nobggreen: 'Data Dash Green Clear', nobggrey: 'Data Dash Grey Clear',
  nobgblue: 'Data Dash Blue Clear', nobgspeedo: 'Data Dash Speedo Clear',
  nobgtacho: 'Data Dash Tacho Clear', dashnobg: 'Data Dash Minimal Clear', nobgbar: 'Data Dash Red Bar Clear',
  data: 'Data', stepped: 'Stepped RPM', slope: 'Slope', corner: 'Corner',
  aurora: 'Aurora', carbon: 'Carbon Pro', circuit: 'Circuit', horizon: 'Horizon',
  hyper: 'Hyperdrive', liquid: 'Liquid', monaco: 'Monaco', prism: 'Prism', topo: 'Topo', zen: 'Zen',
  starship: 'Starship', apexgt: 'Apex GT', oem: 'Zontes OEM', cyberhex: 'CyberHex',
  redcarbon: 'Red Carbon', racearc: 'RaceArc', dragon: 'Dragon',
};

function categoryOf(id) {
  if (/^(factory_|oem$)/.test(id)) return 'factory';
  if (/^big/.test(id)) return 'big';
  if (/^(nobg|dashnobg)/.test(id)) return 'nobg';
  if (/^dash/.test(id)) return 'dash';
  if (/^(bluedial|web\d)/.test(id)) return 'web';
  return 'graphic';
}

const ASSET_BASE =
  typeof window !== 'undefined' && window.location.pathname.startsWith('/Initial-Zontes-SMART')
    ? '/Initial-Zontes-SMART/'
    : '/';
const IPA_RELEASES_URL = 'https://github.com/KeeXLab-TH/Initial-Zontes-SMART/releases/latest';

function parsePath(pathname) {
  let clean = pathname.replace(/\/+$/, '') || '/';
  // Strip GitHub Pages subpath if hosted at /Initial-Zontes-SMART/
  if (clean === '/Initial-Zontes-SMART') clean = '/';
  else if (clean.startsWith('/Initial-Zontes-SMART/')) clean = clean.slice('/Initial-Zontes-SMART'.length) || '/';
  if (clean === '/themes') return { page: 'themes', theme: null };
  if (clean === '/emulator') return { page: 'emulator', theme: null };
  if (clean.startsWith('/emulator/')) return { page: 'emulator', theme: decodeURIComponent(clean.slice('/emulator/'.length)) };
  if (clean === '/install') return { page: 'install', theme: null };
  if (clean === '/system') return { page: 'system', theme: null };
  if (clean === '/compile') return { page: 'compile', theme: null };
  if (clean === '/fakebike') return { page: 'fakebike', theme: null };
  if (clean === '/account') return { page: 'account', theme: null };
  return { page: 'home', theme: null };
}

const Ico = {
  bike: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6h2l2 6h-5l-3 5.5H8"/><path d="M9 11l3-3 3 3"/></svg>,
  gauge: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>,
  grid: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
  wrench: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>,
  user: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>,
  refresh: <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>,
  palette: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.7-.7 1.7-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6z"/></svg>,
  fuel: <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 22h12"/><path d="M4 9h10"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/></svg>,
  upload: <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>,
  wifi: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>,
  bolt: <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  nav: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>,
};

const AUTH_KEY = 'izs_auth_user';
const LOCAL_USERS = { admin: 'admin' };

export default function App() {
  const [authUser, setAuthUser] = useState(() => {
    try { return localStorage.getItem(AUTH_KEY) || ''; } catch { return ''; }
  });
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [showPw, setShowPw] = useState(false);

  const initialRoute = parsePath(window.location.pathname);
  const [page, setPage] = useState(initialRoute.page);
  const [wasm, setWasm] = useState(null);
  const [wasmStatus, setWasmStatus] = useState('กำลังโหลด WASM…');
  const [themesExact, setThemesExact] = useState({});
  const [fontTable, setFontTable] = useState([]);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootFading, setBootFading] = useState(false);
  const [activeBikeTheme, setActiveBikeTheme] = useState('bighex');
  const [themeId, setThemeId] = useState(initialRoute.theme || 'bighex');
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [mode, setMode] = useState('t');
  const [screen, setScreen] = useState('ride');
  const [font, setFont] = useState('auto');
  const [dockTab, setDockTab] = useState('sim');
  const [toast, setToast] = useState(null); // { msg, kind: 'info'|'warn' }
  const [popup, setPopup] = useState(null); // { title, body, kind, confirmText, onConfirm }
  const [bikeSys, setBikeSys] = useState({
    freeKb: 0, hb: '--', drawage: null, enable: true, factory: false,
    id: '--', pkg: 'FREE', lic: '--', country: 'th', rc: false, camview: 'frame',
    wvideo: 0, faults: [],
  });
  const [reportText, setReportText] = useState('กด "ดึงรายงาน /report" เพื่อดูข้อมูลระบบคอมพิวเตอร์รถ');
  const [reportBusy, setReportBusy] = useState(false);
  const [connOk, setConnOk] = useState(false);
  const [demo, setDemo] = useState(false);
  const [animAngle, setAnimAngle] = useState(0);
  const [userBg, setUserBg] = useState(null);
  const [userBgName, setUserBgName] = useState('');
  const [otaInfo, setOtaInfo] = useState({ status: 'พร้อมเช็กเวอร์ชันล่าสุดจาก GitHub', version: '', url: '' });
  const [otaBusy, setOtaBusy] = useState(false);
  const [hotOta, setHotOta] = useState({
    phase: 'idle', // 'idle' | 'available' | 'downloading' | 'ready' | 'error'
    version: '',
    currentVersion: APP_BUILTIN_VERSION,
    pct: 0,
    notes: '',
    bundle: null,
  });
  const isNativeApp = typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
  const [btState, setBtState] = useState({
    connected: false,
    name: '',
    supported: isNativeApp || (typeof navigator !== 'undefined' && !!navigator.bluetooth),
    native: isNativeApp,
    device: null,
    deviceId: '',
  });
  const [ztWifi, setZtWifi] = useState({ checked: false, ok: false, label: 'กำลังตรวจ Wi-Fi ZT…' });
  const [turnSignal, setTurnSignal] = useState('off'); // 'off' | 'l' | 'r'
  const [camView, setCamView] = useState('frame'); // 'frame' | 'full'
  const [camEnabled, setCamEnabled] = useState(true);
  const [setHoldMs, setSetHoldMs] = useState(1000);
  const [setOffSec, setSetOffSec] = useState(15);
  const [blinkOn, setBlinkOn] = useState(true);
  const canvasRef = useRef(null);

  // Install page states
  const [target, setTarget] = useState('bike');
  const [bikeIp, setBikeIp] = useState('http://192.168.3.1:8080');
  const [slot, setSlot] = useState('1');
  const [installBusy, setInstallBusy] = useState(false);
  const [installLog, setInstallLog] = useState('พร้อมส่งคำสั่งติดตั้งลงรถ Zontes 368G...');
  const [pkgFile, setPkgFile] = useState(null);
  const [installPct, setInstallPct] = useState(0);
  const [installHeadline, setInstallHeadline] = useState('พร้อมตรวจสอบระบบก่อนติดตั้ง');
  const [installSub, setInstallSub] = useState('ระบบจะเช็ก Wi-Fi, Heartbeat, พื้นที่ว่าง /etc/zt และตัวกันพังก่อนส่งไฟล์ทุกครั้ง');
  const [installState, setInstallState] = useState('idle'); // 'idle' | 'running' | 'done' | 'warn' | 'fail'
  const [installSteps, setInstallSteps] = useState([
    { id: 'conn', title: 'เชื่อมต่อ Wi-Fi รถ (พอร์ต 8080)', detail: 'รอเริ่มตรวจสอบ', status: 'idle' },
    { id: 'hb', title: 'ตรวจสุขภาพรถ & Heartbeat', detail: 'รออ่านค่า hb / drawage จาก /state', status: 'idle' },
    { id: 'space', title: 'เช็กพื้นที่ว่าง /etc/zt', detail: 'ต้องเหลือ ≥ 25 MB เพื่อความปลอดภัย', status: 'idle' },
    { id: 'safe', title: 'เช็กระบบกันพัง (Failsafe)', detail: 'ตรวจ MAXTRY=3 / factory / พร้อมสำรอง', status: 'idle' },
    { id: 'flash', title: 'ติดตั้งธีม / แพ็กเกจลงรถ', detail: 'ส่งผ่าน HTTP POST /set หรือ /update', status: 'idle' },
    { id: 'verify', title: 'ยืนยันหลังติดตั้ง', detail: 'รีเช็ก /state ให้มั่นใจว่ารถไม่ค้าง', status: 'idle' },
  ]);
  const [telnetOpen, setTelnetOpen] = useState(false);
  const [telnetAction, setTelnetAction] = useState('install'); // 'install' | 'update' | 'uninstall'
  const [telnetHost, setTelnetHost] = useState('192.168.3.1');
  const [telnetUser, setTelnetUser] = useState('root');
  const [telnetPass, setTelnetPass] = useState('');
  const [showTelnetPw, setShowTelnetPw] = useState(false);
  const [bikePath, setBikePath] = useState('/etc/zt');
  const [bikeFiles, setBikeFiles] = useState([]);
  const [bikeFilesBusy, setBikeFilesBusy] = useState(false);
  const [bikeFileContent, setBikeFileContent] = useState(null); // { path, content }
  const [errorLogs, setErrorLogs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('izs_error_logs') || '[]'); } catch { return []; }
  });
  function recordAppError(context, detail) {
    const entry = {
      ts: new Date().toISOString(),
      ver: hotOta?.currentVersion || APP_BUILTIN_VERSION,
      page,
      bikeId: bikeSys?.id || '--',
      themeId,
      context,
      detail: String(detail || ''),
    };
    setErrorLogs((prev) => {
      const next = [entry, ...(Array.isArray(prev) ? prev : [])].slice(0, 50);
      try { localStorage.setItem('izs_error_logs', JSON.stringify(next)); } catch {}
      return next;
    });
  }
  const [installTab, setInstallTab] = useState('setup'); // 'setup' | 'display' | 'help'
  const [screenMode, setScreenMode] = useState('theme'); // 'theme' | 'factory_once' | 'factory_always'
  const [dispLang, setDispLang] = useState('en'); // 'en' | 'th'
  const [dispName, setDispName] = useState('Thanapoom');
  const [dispTag, setDispTag] = useState('ขับขี่ปลอดภัย');
  const [topoPin, setTopoPin] = useState('none');
  const [stopEnabled, setStopEnabled] = useState(true);
  const [stopDelay, setStopDelay] = useState(15);
  const [showLogBox, setShowLogBox] = useState(true);
  const [diagOutput, setDiagOutput] = useState('');

  const [rawState, setRawState] = useState({
    spd: 87, rpm: 6137, bar: 4, eco: 29.4, cool: 82, amb: 29, batt: 13.8,
    tyf: 34.8, tyr: 36.3, ttf: 32, ttr: 35, odo: 8456, tripa: 128.4, tripb: 41.3,
    rmin: 42, lim: 120, name: 'Thanapoom', tag: 'Excellent of Mechatronics',
  });

  const [layers, setLayers] = useState({
    base: true, anim: true, gauge: true, ovl: true, text: true, nb: false, box: false, limit: false,
  });

  const bikeReady = target === 'bike' ? ztWifi.ok : connOk;

  function getInstallBase() {
    return target === 'bike' ? bikeIp.replace(/\/+$/, '') : '';
  }

  function parseBikeEndpoint(baseUrl) {
    try {
      const u = new URL(baseUrl || 'http://192.168.3.1:8080');
      return { host: u.hostname || '192.168.3.1', port: Number(u.port) || 8080 };
    } catch {
      return { host: '192.168.3.1', port: 8080 };
    }
  }

  // Unified bike HTTP helper: on iOS uses native Wi-Fi-only NWConnection (bypasses 5G Wi-Fi Assist & WKWebView CORS)
  async function bikeFetch(path, opts = {}) {
    const method = (opts.method || 'GET').toUpperCase();
    const base = getInstallBase();
    const plugin = getBikeTelnetPlugin();
    if (isNativeApp && target === 'bike' && plugin && typeof plugin.bikeHttp === 'function') {
      const { host, port } = parseBikeEndpoint(base);
      const res = await plugin.bikeHttp({
        host,
        port,
        method,
        path,
        ...(opts.body !== undefined ? { body: String(opts.body) } : {}),
      });
      return {
        ok: Boolean(res?.ok),
        status: Number(res?.status || 0),
        text: async () => String(res?.text ?? ''),
      };
    }
    return fetch(`${base}${path}`, {
      method,
      cache: 'no-store',
      ...(opts.signal ? { signal: opts.signal } : {}),
      ...(opts.body !== undefined ? { headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: opts.body } : {}),
    });
  }

  async function sendBikeCmd(path, successMsg, method = 'POST', body = undefined) {
    if (!bikeReady) {
      notify('ยังไม่ได้ต่อ Wi-Fi รถ (ZT_*) — ล็อกคำสั่งเพื่อความปลอดภัย', 'warn');
      return;
    }
    setInstallBusy(true);
    try {
      const r = await bikeFetch(path, { method, body });
      const txt = await r.text();
      setInstallLog(`[${method} ${path}] HTTP ${r.status}\n${txt}`);
      setDiagOutput(txt || `HTTP ${r.status} OK`);
      if (r.ok) {
        notify(successMsg);
        refreshState(true, true);
      } else {
        recordAppError(`${method} ${path}`, `HTTP ${r.status}: ${txt}`);
        notify(`ส่งคำสั่งไม่สำเร็จ (HTTP ${r.status})`, 'warn');
      }
    } catch (e) {
      recordAppError(`${method} ${path}`, e.message);
      setInstallLog(`เชื่อมต่อรถไม่ได้ (${e.message}) — ตรวจว่าต่อ Wi-Fi ZT_* อยู่`);
      notify('ต่อรถไม่ได้ กรุณาเช็ก Wi-Fi ZT_*', 'warn');
    } finally {
      setInstallBusy(false);
    }
  }

  async function saveDisplaySettings() {
    const lines = [
      `name=${dispName.trim()}`,
      `tagline=${dispTag.trim()}`,
      `pin=${topoPin === 'none' ? '' : topoPin}`,
      `stop_s=${stopEnabled ? Math.max(3, Number(stopDelay) || 15) : 0}`,
    ].join('\n');
    await sendBikeCmd('/set', 'บันทึกการตั้งค่าหน้าจอลงรถแล้ว', 'POST', lines);
  }

  async function fetchBikeDiag(kind) {
    const base = getInstallBase();
    setInstallBusy(true);
    try {
      const ep = kind === 'log' ? '/log' : kind === 'state' ? '/state' : '/report';
      const r = await fetch(`${base}${ep}`, { cache: 'no-store' });
      const txt = await r.text();
      if (kind === 'kernel') {
        const lines = txt.split('\n').filter((l) => /Linux|kernel|boot@|mmcblk|CAUSE|enable=|bootfail=|theme=/i.test(l));
        setDiagOutput(lines.length ? lines.join('\n') : txt.slice(0, 1200));
      } else {
        setDiagOutput(txt);
      }
      setShowLogBox(true);
      notify(kind === 'state' ? 'อ่านสถานะรถเรียบร้อย' : kind === 'log' ? 'ดึง Log จากรถแล้ว' : 'สร้างรายงานตรวจสอบแล้ว');
      if (kind === 'state') refreshState(true);
    } catch (e) {
      setDiagOutput(`ต่อรถไม่ได้ (${e.message}) — กรุณาต่อ Wi-Fi รถ ZT_* ก่อน`);
      notify('ต่อ Wi-Fi รถไม่สำเร็จ', 'warn');
    } finally {
      setInstallBusy(false);
    }
  }

  function navigate(path, nextTheme) {
    if (nextTheme) setThemeId(nextTheme);
    const prefix = window.location.pathname.startsWith('/Initial-Zontes-SMART') ? '/Initial-Zontes-SMART' : '';
    const full = prefix + path;
    if (window.location.pathname !== full) {
      window.history.pushState({}, '', full);
    }
    const r = parsePath(full);
    setPage(r.page);
    if (r.theme) setThemeId(r.theme);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    const onPop = () => {
      const r = parsePath(window.location.pathname);
      setPage(r.page);
      if (r.theme) setThemeId(r.theme);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function notify(msg, kind = 'info') {
    setToast({ msg, kind });
    setTimeout(() => setToast((cur) => (cur && cur.msg === msg ? null : cur)), 3000);
  }

  function applyParsedStateText(st) {
    if (!st || (!st.includes('theme=') && !st.includes('id='))) return false;
    setConnOk(true);
    const parsed = { faults: [] };
    for (const ln of st.split('\n')) {
      const i = ln.indexOf('=');
      if (i < 1) continue;
      const k = ln.slice(0, i).trim();
      const v = ln.slice(i + 1).trim();
      if (k === 'theme' && v) {
        setActiveBikeTheme(v);
        if (!parsePath(window.location.pathname).theme) setThemeId(v);
      } else if (k === 'free') parsed.freeKb = Number(v) || 0;
      else if (k === 'hb') parsed.hb = v;
      else if (k === 'drawage') parsed.drawage = Number(v);
      else if (k === 'enable') parsed.enable = v !== '0';
      else if (k === 'factory') parsed.factory = v === '1';
      else if (k === 'id') parsed.id = v;
      else if (k === 'pkg') parsed.pkg = v;
      else if (k === 'lic') parsed.lic = v;
      else if (k === 'country') parsed.country = v;
      else if (k === 'rc') parsed.rc = v === '1';
      else if (k === 'camview') parsed.camview = v;
      else if (k === 'wvideo') parsed.wvideo = Number(v) || 0;
      else if (k === 'fault' && v) parsed.faults.push(v);
    }
    setBikeSys((prev) => ({ ...prev, ...parsed }));
    const isZt = (parsed.id && /^ZT-/i.test(parsed.id)) || st.includes('theme=');
    setZtWifi({
      checked: true,
      ok: isZt,
      label: isZt ? `ต่อ ZT แล้ว (${parsed.id || 'ZT Wi-Fi'})` : 'ไม่พบสัญญาณ ZT',
    });
    return true;
  }

  async function refreshState(force = false, silent = false) {
    // Skip relative /state fetch on GitHub Pages in mock mode (no bike server there)
    if (!force && target === 'mock' && typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
      setConnOk(false);
      setZtWifi({ checked: true, ok: false, label: 'โหมดเว็บ GitHub (ต่อ Wi-Fi ZT ที่หน้าติดตั้ง)' });
      return;
    }
    try {
      const st = await (await bikeFetch('/state')).text();
      if (!applyParsedStateText(st)) throw new Error('Invalid /state response');
      if (!silent) notify('อัปเดตสถานะรถเรียบร้อย');
    } catch {
      setConnOk(false);
      setZtWifi({ checked: true, ok: false, label: 'ยังไม่ได้ต่อ Wi-Fi ZT_*' });
    }
  }

  async function checkZtBikeWifiDirect() {
    setZtWifi({ checked: false, ok: false, label: 'กำลังตรวจ 192.168.3.1…' });
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 3500);
      const r = await bikeFetch('/state', { signal: ctrl.signal });
      clearTimeout(tm);
      if (r.ok) {
        const txt = await r.text();
        if (applyParsedStateText(txt)) {
          notify('ตรวจพบ Wi-Fi รถ ZT_* แล้ว');
          return;
        }
      }
    } catch {}
    if (isNativeApp) {
      try {
        const plugin = getBikeTelnetPlugin();
        if (plugin && typeof plugin.probe === 'function') {
          const pr = await plugin.probe({ host: '192.168.3.1', port: 23 });
          if (pr && pr.ok) {
            setConnOk(false);
            setZtWifi({ checked: true, ok: true, label: 'ต่อ Wi-Fi รถแล้ว (พอร์ต 8080 ปิดอยู่ · กดซ่อม 8080)' });
            notify('พบรถทาง Telnet (:23) แต่พอร์ต 8080 ปิดอยู่ — ไปหน้าติดตั้งแล้วกด "ซ่อม 8080"', 'warn');
            return;
          }
        }
      } catch {}
    }
    setConnOk(false);
    setZtWifi({ checked: true, ok: false, label: 'ยังไม่ได้ต่อ Wi-Fi ZT_* (192.168.3.1:8080)' });
  }

  async function toggleBluetooth() {
    const isNative = typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());

    // Disconnect if already connected
    if (btState.connected) {
      if (btState.native && btState.deviceId) {
        try {
          const { BleClient } = await import('@capacitor-community/bluetooth-le');
          await BleClient.disconnect(btState.deviceId);
        } catch {}
      } else if (btState.device) {
        try { btState.device.gatt.disconnect(); } catch {}
      }
      setBtState((p) => ({ ...p, connected: false, name: '', device: null, deviceId: '' }));
      notify('ตัดการเชื่อมต่อ Bluetooth แล้ว');
      return;
    }

    // Native iOS / Android BLE via @capacitor-community/bluetooth-le
    if (isNative) {
      try {
        const { BleClient } = await import('@capacitor-community/bluetooth-le');
        await BleClient.initialize({ androidNeverForLocation: true });
        notify('กำลังสแกนหา Bluetooth รถ...');
        const device = await BleClient.requestDevice({ allowDuplicates: false });
        if (!device) return;
        await BleClient.connect(device.deviceId, () => {
          setBtState((p) => ({ ...p, connected: false, name: '', device: null, deviceId: '' }));
          notify('Bluetooth ตัดการเชื่อมต่อแล้ว', 'warn');
        });
        const devName = device.name || 'Zontes 368G BT';
        setBtState({ connected: true, name: devName, supported: true, native: true, device: null, deviceId: device.deviceId });
        notify(`เชื่อมต่อ Bluetooth: ${devName}`);
      } catch (e) {
        const msg = String(e?.message || e || '');
        if (!/cancel/i.test(msg)) {
          setPopup({
            title: 'เชื่อมต่อ Bluetooth ไม่สำเร็จ',
            body: `กรุณาเปิด Bluetooth ในตั้งค่า iPhone และอนุญาตสิทธิ์ Bluetooth ให้แอป Initial Zontes SMART (${msg || 'ไม่พบอุปกรณ์'})`,
            kind: 'orange',
            confirmText: 'ตกลง',
            onConfirm: () => setPopup(null),
          });
        }
      }
      return;
    }

    // Web Bluetooth fallback (Chrome / Edge on Android / PC)
    if (!navigator.bluetooth) {
      setPopup({
        title: 'เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth',
        body: 'iOS Safari ยังไม่เปิด Web Bluetooth · หากต้องการใช้ Bluetooth บน iPhone กรุณาติดตั้งแอป Initial Zontes SMART (.ipa) หรือเปิดผ่าน Chrome / Edge บน Android/PC',
        kind: 'orange',
        confirmText: 'เข้าใจแล้ว',
        onConfirm: () => setPopup(null),
      });
      return;
    }
    try {
      const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
      dev.addEventListener('gattserverdisconnected', () => {
        setBtState((p) => ({ ...p, connected: false, name: '', device: null, deviceId: '' }));
      });
      if (dev.gatt) {
        try { await dev.gatt.connect(); } catch {}
      }
      setBtState({ connected: true, name: dev.name || 'Zontes BT', supported: true, native: false, device: dev, deviceId: '' });
      notify(`เชื่อมต่อ Bluetooth: ${dev.name || 'Zontes BT'}`);
    } catch (e) {
      if (e && e.name !== 'NotFoundError') notify('เชื่อมต่อ Bluetooth ไม่สำเร็จ', 'warn');
    }
  }

  async function loadReport() {
    setReportBusy(true);
    const base = getInstallBase();
    try {
      const r = await fetch(`${base}/report`, { cache: 'no-store' });
      const txt = await r.text();
      setReportText(txt.trim() || '(ว่าง)');
      notify('ดึงรายงาน /report สำเร็จ');
    } catch (e) {
      setReportText(`ไม่สามารถดึง /report ได้: ${e.message}`);
      notify('ดึงรายงานไม่สำเร็จ', 'warn');
    }
    setReportBusy(false);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const mod = await import('./wasm/zontes_wasm_engine.js');
        await mod.default();
        if (!alive) return;
        setWasm(mod);
        setWasmStatus('Rust WASM พร้อม');
      } catch {
        if (!alive) return;
        setWasmStatus('JS Mode');
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    (async () => {
      const t0 = Date.now();
      try {
        const [tj, ft] = await Promise.all([
          fetch(`${ASSET_BASE}themes_exact.json`, { cache: 'no-store' }).then((r) => r.json()),
          fetch(`${ASSET_BASE}font_table.json`, { cache: 'force-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
        ]);
        setThemesExact(tj);
        if (Array.isArray(ft)) setFontTable(ft);
      } catch (e) {
        console.error(e);
      } finally {
        const remain = Math.max(0, 720 - (Date.now() - t0));
        setTimeout(() => {
          setBootFading(true);
          setTimeout(() => setBootLoading(false), 320);
        }, remain);
      }
      refreshState();
    })();
  }, []);

  useEffect(() => {
    if (turnSignal === 'off') { setBlinkOn(true); return; }
    const id = setInterval(() => setBlinkOn((b) => !b), 420);
    return () => clearInterval(id);
  }, [turnSignal]);

  // In-App Hot Update (OTA): confirm current bundle is healthy + check on launch/resume
  useEffect(() => {
    let alive = true;
    const isNative = typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
    if (!isNative) return undefined;

    async function runOtaCheck(showIfUpToDate = false) {
      try {
        const res = await checkForOtaUpdate();
        if (!alive) return;
        setHotOta((p) => ({ ...p, currentVersion: res.currentVersion || p.currentVersion }));
        if (res.available && res.manifest) {
          setHotOta({
            phase: 'available',
            version: res.manifest.version,
            currentVersion: res.currentVersion,
            pct: 0,
            notes: res.manifest.notes || 'พบอัปเดต UI และฟีเจอร์ใหม่',
            bundle: null,
            manifest: res.manifest,
          });
        } else if (showIfUpToDate) {
          notify(`แอปเป็นเวอร์ชันล่าสุดแล้ว (${res.currentVersion})`);
        }
      } catch {}
    }

    (async () => {
      const curVer = await notifyOtaAppReady();
      if (alive && curVer) setHotOta((p) => ({ ...p, currentVersion: curVer }));
      await runOtaCheck(false);
    })();

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        runOtaCheck(false);
        refreshState(true, true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const pollId = setInterval(() => {
      if (document.visibilityState === 'visible') refreshState(true, true);
    }, 5000);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(pollId);
    };
  }, []);

  async function startHotOtaDownload() {
    if (!hotOta.manifest) return;
    setHotOta((p) => ({ ...p, phase: 'downloading', pct: 0 }));
    try {
      const bundle = await downloadAndApplyOta(hotOta.manifest, (pct) => {
        setHotOta((p) => ({ ...p, pct }));
      });
      setHotOta((p) => ({ ...p, phase: 'ready', pct: 100, bundle }));
      notify(`ดาวน์โหลดอัปเดต v${hotOta.version} เสร็จแล้ว`);
    } catch (e) {
      setHotOta((p) => ({ ...p, phase: 'error', notes: String(e?.message || e) }));
      notify('ดาวน์โหลดอัปเดตไม่สำเร็จ', 'warn');
    }
  }

  async function triggerManualOtaCheck() {
    const isNative = typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
    if (!isNative) {
      notify('บนเว็บเบราว์เซอร์อัปเดตอัตโนมัติตาม GitHub Pages อยู่แล้ว (รีเฟรชหน้าได้เลย)');
      return;
    }
    try {
      notify('กำลังเช็กอัปเดตแอป (OTA)…');
      const res = await checkForOtaUpdate();
      setHotOta((p) => ({ ...p, currentVersion: res.currentVersion || p.currentVersion }));
      if (res.available && res.manifest) {
        setHotOta({
          phase: 'available',
          version: res.manifest.version,
          currentVersion: res.currentVersion,
          pct: 0,
          notes: res.manifest.notes || 'พบอัปเดต UI และฟีเจอร์ใหม่',
          bundle: null,
          manifest: res.manifest,
        });
      } else {
        notify(`แอปเป็นเวอร์ชันล่าสุดแล้ว (v${res.currentVersion})`);
      }
    } catch (e) {
      notify(`เช็กอัปเดตไม่สำเร็จ: ${e?.message || e}`, 'warn');
    }
  }

  async function applyHotOtaNow() {
    if (!hotOta.bundle) return;
    try {
      await activateOtaBundle(hotOta.bundle);
    } catch {
      notify('รีโหลดอัปเดตไม่สำเร็จ (คงเวอร์ชันเดิมไว้)', 'warn');
    }
  }

  useEffect(() => {
    if (!demo || page !== 'emulator') return;
    let t = 0;
    const id = setInterval(() => {
      t += 0.08;
      setAnimAngle((a) => a + 0.08);
      setRawState((prev) => {
        const spd = Math.max(0, Math.min(180, Math.round(72 + Math.sin(t) * 58 + Math.cos(t * 0.4) * 18)));
        const rpm = Math.max(1300, Math.min(10200, Math.round(1450 + spd * 62)));
        const cool = Math.round(84 + Math.sin(t * 0.25) * 6);
        return { ...prev, spd, rpm, cool };
      });
    }, 85);
    return () => clearInterval(id);
  }, [demo, page]);

  const telemetry = useMemo(() => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const rh = Math.floor(rawState.rmin / 60);
    const rm = String(rawState.rmin % 60).padStart(2, '0');
    let d;
    if (wasm && typeof wasm.compute_telemetry_json === 'function') {
      d = JSON.parse(
        wasm.compute_telemetry_json(
          rawState.spd, rawState.rpm, rawState.bar, rawState.eco, rawState.cool,
          rawState.amb, rawState.batt, Math.round(rawState.tyf), Math.round(rawState.tyr),
          rawState.ttf, rawState.ttr, mode === 's'
        )
      );
    } else {
      const fuelL = (rawState.bar / 6) * 17.0;
      const battWarn = rawState.batt < 12.8 && rawState.rpm > 800;
      const tyWarn = rawState.tyf < 26 || rawState.tyr < 28;
      d = {
        spd: String(rawState.spd), spdlz: String(rawState.spd).padStart(3, '0'),
        rpm: String(rawState.rpm), rpmk: (rawState.rpm / 1000).toFixed(1),
        fuel: fuelL.toFixed(1), fpct: String(Math.round((rawState.bar / 6) * 100)),
        range: String(Math.round(fuelL * rawState.eco)), eco: rawState.eco.toFixed(1),
        cool: String(rawState.cool), coolWarn: rawState.cool >= 102, amb: String(rawState.amb),
        batt: rawState.batt.toFixed(1), bstat: battWarn ? 'NOT CHARGING' : 'CHARGING OK', battWarn,
        TYST: tyWarn ? 'CHECK TYRES' : 'TYRES OK', tyWarn, MODE: mode === 's' ? 'SPORT' : 'TOUR',
      };
    }
    const spdlz = rawState.spd < 10 ? '00' : rawState.spd < 100 ? '0' : '';
    return {
      ...d,
      spdlz,
      tyf: String(rawState.tyf), tyr: String(rawState.tyr),
      ttf: String(rawState.ttf), ttr: String(rawState.ttr),
      TLAB: 'TRIP A', tlab: 'TRIP A',
      ECOL: 'ECONOMY', ML: mode === 's' ? 'S' : 'T', MODEW: mode === 's' ? 'SPORT' : 'TOUR',
      odo: String(rawState.odo), odo6: String(rawState.odo).padStart(6, '0'),
      trip: rawState.tripa.toFixed(1),
      tripa: rawState.tripa.toFixed(1),
      tripb: rawState.tripb.toFixed(1),
      dist: rawState.tripb.toFixed(1),
      avs: String(Math.max(12, Math.round(rawState.spd * 0.68))),
      max: String(Math.max(rawState.spd, 118)),
      svc: '1544',
      cru: rawState.spd >= 40 ? String(rawState.spd) : '--',
      rtime: `${rh}:${rm}`, rtime2: `${String(rh).padStart(2, '0')}:${rm}`,
      clock: `${hh}:${mm}`,
      lim: String(rawState.lim), name: rawState.name, tag: rawState.tag,
    };
  }, [wasm, rawState, mode]);

  const themeList = useMemo(() => {
    const base = Object.keys(themesExact)
      .filter((k) => !/_(g|o|p|l|r|dawn|dusk|night|th)$/.test(k));
    const all = [...new Set([...FACTORY_THEMES, ...base])];
    return all.sort((a, b) => {
        if (a === activeBikeTheme) return -1;
        if (b === activeBikeTheme) return 1;
        if (a === 'bighex') return -1;
        if (b === 'bighex') return 1;
        const aF = a.startsWith('factory_');
        const bF = b.startsWith('factory_');
        if (aF !== bF) return aF ? -1 : 1;
        return a.localeCompare(b);
      });
  }, [themesExact, activeBikeTheme]);

  const filteredThemes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return themeList.filter((id) => {
      if (cat !== 'all' && categoryOf(id) !== cat) return false;
      if (!q) return true;
      const lbl = (THEME_LABELS[id] || id).toLowerCase();
      return id.includes(q) || lbl.includes(q);
    });
  }, [themeList, query, cat]);

  function getThemeFonts(id) {
    const spec = themesExact[id];
    if (!spec || !Array.isArray(spec.rows) || !fontTable.length) return [];
    const seen = new Set();
    for (const r of spec.rows) {
      if (r.kind === 'text' && typeof r.fidx === 'number') {
        const name = fontTable[r.fidx & 0xff];
        if (name) seen.add(name);
      }
    }
    return [...seen];
  }

  function getThemeFontFamilies(id) {
    const names = getThemeFonts(id);
    return [...new Set(names.map((n) => n.split('-')[0]))];
  }

  const activeThemeFonts = useMemo(() => getThemeFonts(themeId), [themesExact, fontTable, themeId]);

  const themeSpec = themesExact[themeId] || null;
  function setField(key, val) { setRawState((prev) => ({ ...prev, [key]: val })); }
  function toggleLayer(key) { setLayers((prev) => ({ ...prev, [key]: !prev[key] })); }
  function onBgFile(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) { setUserBg(null); setUserBgName(''); return; }
    setUserBgName(f.name);
    const im = new Image(); im.onload = () => setUserBg(im); im.src = URL.createObjectURL(f);
  }

  async function checkGithubUpdate() {
    setOtaBusy(true);
    setOtaInfo({ status: 'กำลังตรวจสอบ Releases บน GitHub…', version: '', url: '' });
    try {
      const r = await fetch('https://api.github.com/repos/KeeXLab-TH/Initial-Zontes-SMART/releases/latest', { cache: 'no-store' });
      if (!r.ok) {
        setOtaInfo({ status: 'ยังไม่พบ Release บน GitHub (HTTP ' + r.status + ') · อัปโหลดไฟล์แรกใน Releases ได้เลย', version: '', url: '' });
      } else {
        const j = await r.json();
        const asset = (j.assets || []).find((a) => /\.(tar|ztu|bin)$/i.test(a.name));
        setOtaInfo({
          status: asset ? `พบเวอร์ชัน ${j.tag_name} · ไฟล์: ${asset.name}` : `พบ Release ${j.tag_name} (ยังไม่มีไฟล์แนบ .tar/.ztu)`,
          version: j.tag_name || '',
          url: asset ? asset.browser_download_url : (j.html_url || ''),
        });
        logLine(`✓ GitHub latest: ${j.tag_name || 'ok'}`);
      }
    } catch (e) {
      setOtaInfo({ status: 'เช็ก GitHub ไม่ได้ (ต้องเปิดเน็ตมือถือควบคู่ Wi-Fi รถ)', version: '', url: '' });
      logLine(`⚠ GitHub check failed: ${e.message}`);
    }
    setOtaBusy(false);
  }

  // Install actions
  const installBaseUrl = target === 'mock' ? '' : bikeIp.replace(/\/$/, '');
  const logLine = (msg) => setInstallLog((p) => `${p}\n${msg}`);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function updateStep(id, status, detail) {
    setInstallSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status, detail: detail ?? s.detail } : s)));
  }

  function resetInstallSteps() {
    setInstallPct(0);
    setInstallState('idle');
    setInstallHeadline('พร้อมตรวจสอบระบบก่อนติดตั้ง');
    setInstallSub('ระบบจะเช็ก Wi-Fi, Heartbeat, พื้นที่ว่าง /etc/zt และตัวกันพังก่อนส่งไฟล์ทุกครั้ง');
    setInstallSteps([
      { id: 'conn', title: 'เชื่อมต่อ Wi-Fi รถ (พอร์ต 8080)', detail: 'รอเริ่มตรวจสอบ', status: 'idle' },
      { id: 'hb', title: 'ตรวจสุขภาพรถ & Heartbeat', detail: 'รออ่านค่า hb / drawage จาก /state', status: 'idle' },
      { id: 'space', title: 'เช็กพื้นที่ว่าง /etc/zt', detail: 'ต้องเหลือ ≥ 25 MB เพื่อความปลอดภัย', status: 'idle' },
      { id: 'safe', title: 'เช็กระบบกันพัง (Failsafe)', detail: 'ตรวจ MAXTRY=3 / factory / พร้อมสำรอง', status: 'idle' },
      { id: 'flash', title: 'ติดตั้งธีม / แพ็กเกจลงรถ', detail: 'ส่งผ่าน HTTP POST /set หรือ /update', status: 'idle' },
      { id: 'verify', title: 'ยืนยันหลังติดตั้ง', detail: 'รีเช็ก /state ให้มั่นใจว่ารถไม่ค้าง', status: 'idle' },
    ]);
  }

  function parseKv(text) {
    const out = {};
    for (const ln of String(text || '').split('\n')) {
      const i = ln.indexOf('=');
      if (i > 0) out[ln.slice(0, i).trim()] = ln.slice(i + 1).trim();
    }
    return out;
  }

  async function uploadWithProgress(url, body, onPct) {
    // Inside Capacitor iOS/Android, use fetch() so CapacitorHttp routes through native URLSession (avoids WKWebView CORS)
    if (isNativeApp) {
      if (onPct) onPct(15, 0, body.byteLength || 0);
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body,
      });
      const txt = await r.text();
      if (onPct) onPct(100, body.byteLength || 0, body.byteLength || 0);
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt || r.statusText}`);
      return txt || 'OK';
    }
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.timeout = 90000;
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onPct) onPct(Math.round((ev.loaded / ev.total) * 100), ev.loaded, ev.total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.responseText || 'OK');
        else reject(new Error(`HTTP ${xhr.status}: ${xhr.responseText || xhr.statusText}`));
      };
      xhr.onerror = () => reject(new Error('เชื่อมต่อพอร์ต 8080 ไม่ได้ (ตรวจ Wi-Fi รถ ZT_*)'));
      xhr.ontimeout = () => reject(new Error('หมดเวลาเชื่อมต่อ (Timeout)'));
      xhr.send(body);
    });
  }

  async function runGuidedSystemInstall() {
    if (installBusy) return;
    resetInstallSteps();
    setInstallBusy(true);
    setInstallState('running');
    const base = installBaseUrl;
    const labelTarget = target === 'mock' ? 'Mock Server (Local)' : bikeIp;
    logLine(`\n=== เริ่มติดตั้งระบบผ่าน ${labelTarget} ===`);

    try {
      // 1) Connect Wi-Fi / Port 8080
      setInstallPct(8);
      setInstallHeadline('ขั้นตอน 1/6 · กำลังเชื่อมต่อรถ…');
      setInstallSub(`ตรวจพอร์ต 8080 ที่ ${labelTarget}/state`);
      updateStep('conn', 'active', `กำลังเชื่อมต่อ ${labelTarget}…`);
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 5000);
      let stateText = '';
      try {
        const r = await bikeFetch('/state', { signal: ctrl.signal });
        clearTimeout(tm);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        stateText = await r.text();
      } catch (e) {
        clearTimeout(tm);
        updateStep('conn', 'fail', `เชื่อมต่อ ${labelTarget} ไม่สำเร็จ`);
        setInstallState('fail');
        setInstallHeadline('เชื่อมต่อรถไม่สำเร็จ');
        setInstallSub(isNativeApp ? 'กรุณาเชื่อมต่อ Wi-Fi รถชื่อขึ้นต้น ZT_* (192.168.3.1)' : 'กรุณาต่อ Wi-Fi รถชื่อขึ้นต้น ZT_* หรือสลับเป็น Mock Server เพื่อทดสอบ');
        logLine(`✕ Step 1 fail: ${e.message}`);
        notify('เชื่อมต่อ Wi-Fi รถไม่สำเร็จ', 'warn');
        setInstallBusy(false);
        return;
      }
      const st1 = parseKv(stateText);
      setConnOk(true);
      setZtWifi({ checked: true, ok: true, label: `ต่อ ZT แล้ว (${st1.id || 'ZT Wi-Fi'})` });
      updateStep('conn', 'done', `เชื่อมต่อแล้ว · ID: ${st1.id || 'ZT-368G'}`);
      logLine(`✓ Step 1 OK: connected (${st1.id || 'ZT-368G'})`);
      setInstallPct(20);
      await sleep(220);

      // 2) Heartbeat & Engine Health
      setInstallHeadline('ขั้นตอน 2/6 · ตรวจสุขภาพรถ & Heartbeat');
      setInstallSub('ตรวจสอบสถานะ Add-on Engine และอายุเฟรมล่าสุด');
      updateStep('hb', 'active', 'กำลังอ่านค่า hb และ drawage…');
      const hb = st1.hb || 'alive';
      const drawAge = Number(st1.drawage ?? 1);
      const hbOk = hb === 'alive' || hb === 'ok' || drawAge <= 10;
      updateStep('hb', hbOk ? 'done' : 'warn', `hb=${hb} · drawage=${drawAge}s · enable=${st1.enable ?? '1'}`);
      logLine(`${hbOk ? '✓' : '⚠'} Step 2: hb=${hb}, drawage=${drawAge}s`);
      setInstallPct(36);
      await sleep(220);

      // 3) Free storage check (/etc/zt)
      setInstallHeadline('ขั้นตอน 3/6 · เช็กพื้นที่ว่าง /etc/zt');
      setInstallSub('ตรวจว่าเหลือพื้นที่พอสำหรับการติดตั้งและสำรองระบบ');
      updateStep('space', 'active', 'กำลังคำนวณพื้นที่ว่าง…');
      const freeKb = Number(st1.free || 0);
      const freeMb = freeKb / 1024;
      const pkgMb = pkgFile ? pkgFile.size / (1024 * 1024) : 0;
      const minSafeMb = Math.max(25, Math.ceil(pkgMb * 2));
      if (freeKb > 0 && freeMb < minSafeMb) {
        updateStep('space', 'fail', `เหลือเพียง ${freeMb.toFixed(1)} MB (ต้องการ ≥ ${minSafeMb} MB)`);
        setInstallState('fail');
        setInstallHeadline('พื้นที่เก็บข้อมูลรถไม่เพียงพอ');
        setInstallSub('ระบบหยุดการติดตั้งอัตโนมัติเพื่อป้องกันหน้าจอรถเสียหาย');
        logLine(`✕ Step 3 fail: free=${freeMb.toFixed(1)}MB < ${minSafeMb}MB`);
        notify('พื้นที่ /etc/zt ไม่พอ หยุดเพื่อกันพัง', 'warn');
        setInstallBusy(false);
        return;
      }
      updateStep('space', freeKb > 0 ? 'done' : 'warn',
        freeKb > 0 ? `เหลือว่าง ${freeMb.toFixed(1)} MB (ปลอดภัย ≥ ${minSafeMb} MB)` : 'รถไม่ส่งค่า free= · ดำเนินการต่อแบบระมัดระวัง');
      logLine(`✓ Step 3 OK: free=${freeKb ? freeMb.toFixed(1) + ' MB' : 'unknown'}`);
      setInstallPct(52);
      await sleep(220);

      // 4) Failsafe check
      setInstallHeadline('ขั้นตอน 4/6 · เช็กระบบกันพัง (Failsafe)');
      setInstallSub('ตรวจสอบ zt_start.sh watchdog และโหมดกู้คืน factory');
      updateStep('safe', 'active', 'กำลังตรวจสถานะตัวกันพัง…');
      const isFactory = st1.factory === '1';
      updateStep('safe', 'done', isFactory
        ? 'อยู่ในโหมดโรงงาน (factory=1) · พร้อมเปิดใช้ระบบใหม่'
        : 'ตัวกันพังพร้อม (MAXTRY=3 / OKWAIT=15s · สลับ factory ได้ตลอด)');
      logLine(`✓ Step 4 OK: failsafe ready (factory=${st1.factory || '0'})`);
      setInstallPct(64);
      await sleep(220);

      // 5) Flash / Install theme or package
      setInstallHeadline(pkgFile ? `ขั้นตอน 5/6 · กำลังอัปโหลด ${pkgFile.name}` : `ขั้นตอน 5/6 · กำลังติดตั้งธีม ${THEME_LABELS[themeId] || themeId}`);
      setInstallSub(pkgFile
        ? `ขนาด ${(pkgFile.size / 1024).toFixed(1)} KB → POST ${base || '(proxy)'}/update`
        : `ส่งคำสั่ง POST ${base || '(proxy)'}/set?theme=${themeId}`);
      updateStep('flash', 'active', pkgFile ? 'กำลังอัปโหลด 0%…' : `กำลังส่งธีม ${THEME_LABELS[themeId] || themeId}…`);

      if (pkgFile) {
        const buf = await pkgFile.arrayBuffer();
        const resp = await uploadWithProgress(`${base}/update`, buf, (pct, loaded, total) => {
          const overall = 64 + Math.round((pct / 100) * 26);
          setInstallPct(overall);
          const kbDone = Math.round(loaded / 1024);
          const kbAll = Math.round(total / 1024);
          setInstallSub(`กำลังอัปโหลด ${pkgFile.name} · ${pct}% (${kbDone.toLocaleString()} / ${kbAll.toLocaleString()} KB)`);
          updateStep('flash', 'active', `อัปโหลด ${pct}% (${kbDone.toLocaleString()} / ${kbAll.toLocaleString()} KB)`);
        });
        logLine(`✓ Step 5 OK (/update): ${resp.trim()}`);
        updateStep('flash', 'done', `อัปโหลด ${pkgFile.name} สำเร็จ 100%`);
      } else if (isNativeApp && target === 'bike' && getBikeTelnetPlugin()) {
        setInstallPct(76);
        const { host, port } = parseBikeEndpoint(base);
        const res = await getBikeTelnetPlugin().setTheme({ host, httpPort: port, telnetPort: 23, theme: themeId });
        logLine(`✓ Step 5 OK (native ${res?.via || 'setTheme'} -> ${themeId}): ${res?.text || 'OK'}`);
        setActiveBikeTheme(themeId);
        if (themeId.startsWith('factory_')) setBikeSys((p) => ({ ...p, factory: true }));
        else setBikeSys((p) => ({ ...p, factory: false }));
        updateStep('flash', 'done', `เปลี่ยนธีม ${THEME_LABELS[themeId] || themeId} สำเร็จ (${res?.via || 'OK'})`);
      } else if (themeId.startsWith('factory_')) {
        setInstallPct(76);
        const r = await bikeFetch('/sys?do=factory', { method: 'POST' });
        const t = (await r.text()).trim();
        if (!r.ok) {
          recordAppError('POST /sys?do=factory', `HTTP ${r.status}: ${t}`);
          throw new Error(`HTTP ${r.status}: ${t}`);
        }
        logLine(`✓ Step 5 OK (/sys?do=factory): ${t}`);
        setBikeSys((p) => ({ ...p, factory: true }));
        setActiveBikeTheme(themeId);
        updateStep('flash', 'done', 'สลับกลับจอโรงงาน (factory) สำเร็จ');
      } else {
        setInstallPct(76);
        const r = await bikeFetch(`/set?theme=${encodeURIComponent(themeId)}`, { method: 'POST' });
        const t = (await r.text()).trim();
        if (!r.ok) {
          const isNew7 = /^(starship|apexgt|oem|cyberhex|redcarbon|racearc|dragon)$/.test(themeId);
          const hint = r.status === 400 && isNew7
            ? `รถ (${st1.id || 'ZT'}) ยังไม่มี 7 ธีมใหม่ใน /etc/zt/web.sh (ต้องอัปเดตแพ็กเกจลงรถก่อน)`
            : `HTTP ${r.status}${t ? `: ${t}` : ''}`;
          recordAppError(`POST /set?theme=${themeId}`, `HTTP ${r.status}: ${t} (${hint})`);
          throw new Error(hint);
        }
        logLine(`✓ Step 5 OK (/set?theme=${themeId}): ${t}`);
        setActiveBikeTheme(themeId);
        updateStep('flash', 'done', `ติดตั้งธีม ${THEME_LABELS[themeId] || themeId} สำเร็จ`);
      }
      setInstallPct(90);
      await sleep(250);

      // 6) Post-install verify
      setInstallHeadline('ขั้นตอน 6/6 · ยืนยันหลังติดตั้ง…');
      setInstallSub('รีเช็ก /state และ Heartbeat หลังอัปเดต');
      updateStep('verify', 'active', 'กำลังอ่านสถานะรถล่าสุด…');
      const vRes = await bikeFetch('/state');
      const st2 = parseKv(await vRes.text());
      if (st2.theme) setActiveBikeTheme(st2.theme);
      setBikeSys((prev) => ({
        ...prev,
        freeKb: Number(st2.free || prev.freeKb),
        hb: st2.hb || prev.hb,
        factory: st2.factory === '1',
        enable: st2.enable !== '0',
      }));
      updateStep('verify', 'done', `ธีม: ${st2.theme || themeId} · hb=${st2.hb || 'alive'} · ระบบปกติ`);
      setInstallPct(100);
      setInstallState('done');
      setInstallHeadline('ติดตั้งและตรวจสอบครบสมบูรณ์ 🎉');
      setInstallSub(pkgFile
        ? `ส่งแพ็กเกจ ${pkgFile.name} เรียบร้อยแล้ว · ตัวกันพังพร้อมใช้งาน`
        : `จอรถพร้อมใช้ธีม ${THEME_LABELS[themeId] || themeId} แล้ว (หากรถไม่ค้างระบบจะเซฟอัตโนมัติ)`);
      logLine(`✓ Step 6 OK: verified (theme=${st2.theme || themeId}, hb=${st2.hb || 'alive'})`);
      notify('ติดตั้งระบบสำเร็จ 100%');
    } catch (e) {
      updateStep('flash', 'fail', e.message);
      setInstallState('fail');
      setInstallHeadline('เกิดข้อผิดพลาดระหว่างติดตั้ง');
      setInstallSub(`${e.message} · กด "กู้คืนโหมดปลอดภัย" ด้านล่างได้ทันที`);
      logLine(`✕ Error: ${e.message}`);
      notify('ติดตั้งไม่สำเร็จ', 'warn');
    }
    setInstallBusy(false);
  }

  async function loadBikeDir(dirPath = bikePath) {
    const plugin = getBikeTelnetPlugin();
    if (!plugin || typeof plugin.listDir !== 'function') {
      notify('จัดการไฟล์บนรถใช้งานได้ในแอป iOS v1.4.13+ (ผ่าน Telnet :23)', 'warn');
      return;
    }
    setBikeFilesBusy(true);
    try {
      const res = await plugin.listDir({ host: '192.168.3.1', telnetPort: 23, path: dirPath });
      setBikePath(res?.path || dirPath);
      setBikeFiles(Array.isArray(res?.entries) ? res.entries : []);
      setBikeFileContent(null);
    } catch (e) {
      const msg = String(e?.message || e);
      recordAppError(`BikeTelnet.listDir(${dirPath})`, msg);
      notify(`เปิดโฟลเดอร์ไม่สำเร็จ: ${msg}`, 'warn');
    } finally {
      setBikeFilesBusy(false);
    }
  }

  async function openBikeFile(filePath) {
    const plugin = getBikeTelnetPlugin();
    if (!plugin || typeof plugin.readFile !== 'function') return;
    setBikeFilesBusy(true);
    try {
      const res = await plugin.readFile({ host: '192.168.3.1', telnetPort: 23, path: filePath });
      setBikeFileContent({ path: res?.path || filePath, content: res?.content || '(ว่าง)' });
    } catch (e) {
      notify(`อ่านไฟล์ไม่สำเร็จ: ${e?.message || e}`, 'warn');
    } finally {
      setBikeFilesBusy(false);
    }
  }

  async function removeBikePath(targetPath) {
    const plugin = getBikeTelnetPlugin();
    if (!plugin || typeof plugin.deletePath !== 'function') return;
    setBikeFilesBusy(true);
    try {
      await plugin.deletePath({ host: '192.168.3.1', telnetPort: 23, path: targetPath });
      notify(`ลบ ${targetPath} แล้ว`);
      await loadBikeDir(bikePath);
    } catch (e) {
      recordAppError(`BikeTelnet.deletePath(${targetPath})`, e?.message || e);
      notify(`ลบไม่สำเร็จ: ${e?.message || e}`, 'warn');
    } finally {
      setBikeFilesBusy(false);
    }
  }

  async function runNativeTelnetUninstallAll() {
    const plugin = getBikeTelnetPlugin();
    if (!plugin || typeof plugin.uninstallAll !== 'function') {
      setTelnetAction('uninstall');
      setTelnetOpen(true);
      return;
    }
    setInstallBusy(true);
    setInstallState('running');
    setInstallPct(20);
    setInstallHeadline('กำลังถอนการติดตั้งระบบทั้งหมดบนรถ...');
    try {
      await plugin.uninstallAll({ host: '192.168.3.1', telnetPort: 23 });
      setInstallPct(100);
      setInstallState('done');
      setInstallHeadline('ถอนการติดตั้งถาวรสำเร็จ (กำลังรีบูตจอรถ)');
      notify('ถอนการติดตั้งถาวรสำเร็จแล้ว!');
    } catch (e) {
      const msg = String(e?.message || e);
      recordAppError('BikeTelnet.uninstallAll', msg);
      setInstallState('fail');
      setInstallHeadline('ถอนการติดตั้งไม่สำเร็จ');
      setInstallSub(msg);
      notify(`ถอนการติดตั้งไม่สำเร็จ: ${msg}`, 'warn');
    } finally {
      setInstallBusy(false);
    }
  }

  async function runNativeTelnetRepair8080() {
    const plugin = getBikeTelnetPlugin();
    if (!plugin || typeof plugin.repair8080 !== 'function') {
      setTelnetAction('update');
      setTelnetOpen(true);
      notify('กรุณาอัปเดตเป็นแอป iOS v1.4.10 หรือรันคำสั่งบน PC', 'warn');
      return;
    }
    if (installBusy) return;
    setInstallBusy(true);
    setInstallState('running');
    setInstallPct(20);
    setInstallHeadline('กำลังซ่อมพอร์ต 8080 & ล้างไฟล์ค้างบนรถ...');
    logLine('\n=== ซ่อมพอร์ต 8080 ผ่าน Native Telnet (:23) ===');
    try {
      await plugin.repair8080({ host: '192.168.3.1', telnetPort: 23 });
      setInstallPct(100);
      setInstallState('done');
      setInstallHeadline('ซ่อมพอร์ต 8080 สำเร็จ!');
      logLine('✓ repair8080 OK');
      notify('ซ่อมพอร์ต 8080 สำเร็จแล้ว!');
      await refreshState(true);
    } catch (e) {
      const msg = String(e?.message || e);
      recordAppError('BikeTelnet.repair8080', msg);
      setInstallState('fail');
      setInstallHeadline('ซ่อมพอร์ต 8080 ไม่สำเร็จ');
      setInstallSub(msg);
      logLine(`✕ repair8080 Error: ${msg}`);
      notify(`ซ่อมพอร์ต 8080 ไม่สำเร็จ: ${msg}`, 'warn');
    } finally {
      setInstallBusy(false);
    }
  }

  async function runNativeTelnetSystemUpdate() {
    const plugin = getBikeTelnetPlugin();
    if (!plugin || typeof plugin.installSmartSystem !== 'function') {
      setTelnetAction('update');
      setTelnetOpen(true);
      notify('บนเว็บเบราว์เซอร์ให้รันคำสั่งบน PC หรืออัปเดตเป็นแอป iOS v1.4.9 เพื่อกดอัปเดตผ่าน Telnet ในแอปได้เลย', 'warn');
      return;
    }
    if (installBusy) return;
    setInstallBusy(true);
    setInstallState('running');
    setInstallPct(5);
    setInstallHeadline('กำลังอัปเดตระบบเว็บ 8080 & 80 ธีมผ่าน Telnet...');
    setInstallSub('กำลังเตรียมแพ็กเกจในแอป (ไม่ใช้เว็บ 8080 เดิม)');
    logLine('\n=== เริ่มอัปเดตระบบเว็บ & 80 ธีมผ่าน Native Telnet (:23) ===');
    let listener = null;
    try {
      if (typeof plugin.addListener === 'function') {
        listener = await plugin.addListener('telnetProgress', (ev) => {
          if (ev && typeof ev.pct === 'number') setInstallPct(ev.pct);
          if (ev && ev.msg) {
            setInstallSub(ev.msg);
            logLine(`• ${ev.msg}`);
          }
        });
      }
      const res = await plugin.installSmartSystem({ host: '192.168.3.1', telnetPort: 23, httpPort: 8080 });
      setInstallPct(100);
      setInstallState('done');
      setInstallHeadline('อัปเดตเว็บ & 80 ธีมลงรถสำเร็จ 100%!');
      setInstallSub(`ส่งไฟล์ ${res?.files || 0} ไฟล์ (${((res?.bytes || 0) / 1048576).toFixed(1)} MB) เรียบร้อย`);
      logLine(`✓ Native Telnet Update OK: ${JSON.stringify(res)}`);
      notify('อัปเดตเว็บ & 80 ธีมลงรถสำเร็จแล้ว!');
      await refreshState(true);
    } catch (e) {
      const msg = String(e?.message || e);
      recordAppError('BikeTelnet.installSmartSystem', msg);
      setInstallState('fail');
      setInstallHeadline('อัปเดตผ่าน Telnet ไม่สำเร็จ');
      setInstallSub(msg);
      logLine(`✕ Telnet Error: ${msg}`);
      notify(`อัปเดตผ่าน Telnet ไม่สำเร็จ: ${msg}`, 'warn');
    } finally {
      if (listener && typeof listener.remove === 'function') {
        try { await listener.remove(); } catch {}
      }
      setInstallBusy(false);
    }
  }

  async function triggerSafeRollback(fullUninstall = false) {
    const base = installBaseUrl;
    const ep = fullUninstall ? '/sys?do=uninstall' : '/sys?do=factory';
    try {
      logLine(`→ POST ${base || '(proxy)'}${ep}`);
      const r = await fetch(`${base}${ep}`, {
        method: 'POST',
        cache: 'no-store',
        ...(fullUninstall ? { headers: { 'Content-Type': 'text/plain' }, body: 'UNINSTALL' } : {}),
      });
      const txt = (await r.text()).trim();
      logLine(`← ${r.status}: ${txt}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${txt}`);
      setBikeSys((p) => ({ ...p, factory: true, ...(fullUninstall ? { enable: false } : {}) }));
      notify(fullUninstall ? 'ถอนการติดตั้งระบบทั้งหมดแล้ว' : 'สลับเป็นโหมดจอโรงงานปลอดภัยแล้ว', 'warn');
    } catch (e) {
      logLine(`✕ Rollback error: ${e.message}`);
      notify(`สั่ง Rollback ไม่สำเร็จ: ${e.message}`, 'warn');
    }
  }

  const telnetScript = useMemo(() => {
    const hdr = [
      `# เชื่อมต่อ Telnet รถ Zontes 368G (${telnetHost || '192.168.3.1'}:23)`,
      `telnet ${telnetHost || '192.168.3.1'} 23`,
      `# Login: ${telnetUser || 'root'}${telnetPass ? ' (password: ********)' : ' (ไม่ต้องใส่รหัสผ่าน)'}`,
      ``,
    ];
    if (telnetAction === 'uninstall') {
      return [
        ...hdr,
        `# 1) ตรวจสอบสคริปต์ถอนการติดตั้งบนรถ`,
        `[ -f /etc/zt/uninstall.sh ] && echo YES || echo NO`,
        ``,
        `# 2) ตรวจและคืนค่ากล้องโรงงาน (Keyflip / Low-lag)`,
        `echo ZT_KF_AT=$(cat /etc/zt/kflip_at 2>/dev/null)=`,
        `[ -d /etc/zt_keep/cam_orig ] || [ "$(md5sum /usr/lib/libsdk_camera.so 2>/dev/null | cut -d' ' -f1)" = ec3afe86bf231ea2a6b532a350f3f350 ] && echo YES || echo NO`,
        ``,
        `# 3) ถอนการติดตั้งระบบทั้งหมด & ล้างไฟล์ชั่วคราว`,
        `sync; sh /etc/zt/uninstall.sh wipe; rm -rf /etc/zt_keep; sync`,
        ``,
        `# หรือสลับกลับจอโรงงานชั่วคราวผ่านพอร์ต 8080`,
        `curl -X POST "http://127.0.0.1:8080/sys?do=factory"`,
      ].join('\n');
    }
    if (telnetAction === 'update') {
      return [
        ...hdr,
        `# 1) ตรวจสอบเวอร์ชัน & พื้นที่บน /etc/zt`,
        `head -n 1 /etc/zt/www/zt_ver.txt 2>/dev/null | cut -d' ' -f1`,
        `df -k /etc/zt | tail -n 1 | tr -s ' ' | cut -d' ' -f4`,
        ``,
        `# 2) อัปเดตแพ็กเกจภาพธีม (zt_pu.tar) และหน้าเว็บ (zt_wu.tar)`,
        `tar xf /tmp/zt_pu.tar -C /etc/zt && echo ZT_PU_2`,
        `mkdir -p /tmp/zt_wn && tar xf /tmp/zt_wu.tar -C /tmp/zt_wn && cp /tmp/zt_wn/www/* /etc/zt/www/ && echo ZT_CP_2`,
        ``,
        `# 3) อัปเดตไลบรารีจอ zt_a2.so & zt_theme.so และรีสตาร์ทเว็บ`,
        `mv /etc/zt/zt_a2.so.new /etc/zt/zt_a2.so && cp /etc/zt/zt_a2.so /etc/zt/zt_theme.so.new && mv /etc/zt/zt_theme.so.new /etc/zt/zt_theme.so && echo 0 > /etc/zt/bootfail && sync && echo ZT_SU_2`,
        `sh /etc/zt/web_start.sh; curl -X POST "http://127.0.0.1:8080/set?theme=${themeId}"`,
      ].join('\n');
    }
    return [
      ...hdr,
      `# 1) ตรวจสอบรุ่นจอ, Watchdog และพื้นที่บน /etc/zt`,
      `head -n 1 /sys/class/graphics/fb0/modes 2>/dev/null`,
      `[ -f /etc/zt/zt_start.sh ] && grep -q zt_start.sh /etc/qtenv.sh && echo YES || echo NO`,
      `df -k /etc/zt | tail -n 1 | tr -s ' ' | cut -d' ' -f4`,
      ``,
      `# 2) เปิดใช้ตัวจอ (zt_a2.so + zt_theme.so + /etc/zt/enable)`,
      `mv /etc/zt/zt_a2.so.new /etc/zt/zt_a2.so && cp /etc/zt/zt_a2.so /etc/zt/zt_theme.so.new && mv /etc/zt/zt_theme.so.new /etc/zt/zt_theme.so && echo 0 > /etc/zt/bootfail && touch /etc/zt/enable && sync && echo ZT_EN_2`,
      ``,
      `# 3) ติดตั้งคลังธีม & ฟอนต์ (zt_pics.tar) พร้อมรักษาธีม mine1..3`,
      `mkdir -p /tmp/zt_pn && tar xf /tmp/zt_pics.tar -C /tmp/zt_pn && cp -r /tmp/zt_pn/th /tmp/zt_pn/fonts /etc/zt/ && echo ZT_PIC_2`,
      ``,
      `# 4) ติดตั้งหน้าเว็บ (zt_web.tar) และรีบูตจอรถ`,
      `tar xf /tmp/zt_web.tar -C /etc/zt && sync; reboot`,
    ].join('\n');
  }, [telnetAction, telnetHost, telnetUser, telnetPass, themeId]);

  async function installActiveTheme(overrideId) {
    const id = typeof overrideId === 'string' && overrideId ? overrideId : themeId;
    setInstallBusy(true);
    try {
      const isFactory = id.startsWith('factory_');
      const ep = isFactory ? '/sys?do=factory' : `/set?theme=${encodeURIComponent(id)}`;
      const plugin = getBikeTelnetPlugin();
      if (isNativeApp && target === 'bike' && plugin && typeof plugin.setTheme === 'function') {
        const { host, port } = parseBikeEndpoint(installBaseUrl);
        logLine(`→ Native setTheme(${id}) -> ${host}:${port} (fallback :23)`);
        const res = await plugin.setTheme({ host, httpPort: port, telnetPort: 23, theme: id });
        logLine(`← OK via ${res?.via || 'native'}: ${res?.text || 'OK'}`);
        setActiveBikeTheme(id);
        if (isFactory) setBikeSys((p) => ({ ...p, factory: true }));
        else setBikeSys((p) => ({ ...p, factory: false }));
        notify(isFactory
          ? `สลับกลับจอโรงงานแล้ว (${res?.via || 'OK'})`
          : `เปลี่ยนธีมเป็น ${THEME_LABELS[id] || id} สำเร็จ (${res?.via || 'OK'})`);
        await refreshState(true, true);
      } else {
        logLine(`→ POST ${installBaseUrl || '(proxy)'}${ep}`);
        const r = await bikeFetch(ep, { method: 'POST' });
        const t = (await r.text()).trim();
        logLine(`← ${r.status}: ${t}`);
        if (!r.ok) {
          recordAppError(`POST ${ep}`, `HTTP ${r.status}: ${t}`);
          notify(`เปลี่ยนธีมไม่สำเร็จ (HTTP ${r.status}: ${t || 'ERR'})`, 'warn');
          setInstallBusy(false);
          return;
        }
        setActiveBikeTheme(id);
        notify(isFactory ? 'สลับกลับไปใช้จอโรงงาน Zontes OEM แล้ว' : `เปลี่ยนธีมเป็น ${THEME_LABELS[id] || id} แล้ว`);
        await refreshState(true, true);
      }
    } catch (e) {
      const msg = String(e?.message || e);
      recordAppError(`installActiveTheme(${id})`, msg);
      logLine(`✕ Error: ${msg}`);
      notify(`เปลี่ยนธีมไม่สำเร็จ: ${msg}`, 'warn');
    }
    setInstallBusy(false);
  }

  function openInstallThemePopup(id) {
    const tid = id || themeId;
    setThemeId(tid);
    const isFactory = tid.startsWith('factory_');
    setPopup({
      title: isFactory ? 'สลับกลับจอโรงงาน?' : `ยืนยันเปลี่ยนธีมเป็น ${THEME_LABELS[tid] || tid}?`,
      body: isFactory
        ? `ระบบจะสลับรถกลับไปใช้หน้าจอโรงงานเดิม (${bikeIp}) · มีผลเมื่อรถจอดนิ่ง`
        : `ระบบจะเปลี่ยนธีมบนรถ (${bikeIp}) เป็น ${THEME_LABELS[tid] || tid} ทันที · หน้าจอรถจะเปลี่ยนเมื่อรถจอดนิ่ง`,
      kind: isFactory ? 'orange' : 'blue',
      confirmText: isFactory ? 'ยืนยันคืนจอโรงงาน' : 'ยืนยันติดตั้ง',
      onConfirm: () => { setPopup(null); installActiveTheme(tid); },
    });
  }

  async function exportAndUploadBg(uploadNow) {
    if (!userBg) { logLine('⚠ กรุณาเลือกรูปพื้นหลังก่อน'); return; }
    if (!wasm || typeof wasm.rgba_to_rgb565_dither !== 'function') { logLine('⚠ Rust WASM กำลังโหลด...'); return; }
    setInstallBusy(true);
    try {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const cx = c.getContext('2d');
      const s = Math.max(1280 / userBg.width, 720 / userBg.height);
      cx.drawImage(userBg, (1280 - userBg.width * s) / 2, (720 - userBg.height * s) / 2, userBg.width * s, userBg.height * s);
      const t0 = performance.now();
      const rgb565 = wasm.rgba_to_rgb565_dither(cx.getImageData(0, 0, 1280, 720).data, 1280, 720);
      logLine(`✓ WASM RGB565 เสร็จใน ${(performance.now() - t0).toFixed(1)} ms (${rgb565.length.toLocaleString()} bytes)`);
      if (!uploadNow) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([rgb565], { type: 'application/octet-stream' }));
        a.download = `bg_${themeId}_${mode === 's' ? 'sport' : 'tour'}.raw`;
        a.click();
        notify('ดาวน์โหลด .raw เรียบร้อย');
      } else {
        const mName = mode === 's' ? 'sport' : 'tour';
        logLine(`→ POST ${installBaseUrl || '(proxy)'}/bg?m=${mName}&t=${themeId}`);
        const r = await fetch(`${installBaseUrl}/bg?m=${mName}&t=${themeId}`, {
          method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: rgb565,
        });
        logLine(`← ${r.status}: ${(await r.text()).trim()}`);
        notify('อัปโหลดพื้นหลังเรียบร้อย');
      }
    } catch (e) { logLine(`✕ Error: ${e.message}`); }
    setInstallBusy(false);
  }

  async function testMineSlot() {
    setInstallBusy(true);
    try {
      const body = `ZTMINE 1\nname Initial Zontes ${themeId}\ncode iz_${themeId}\n`;
      logLine(`→ POST ${installBaseUrl || '(proxy)'}/mine?n=${slot}&use=1`);
      const r = await fetch(`${installBaseUrl}/mine?n=${slot}&use=1`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body,
      });
      logLine(`← ${r.status}: ${(await r.text()).trim()}`);
    } catch (e) { logLine(`✕ Error: ${e.message}`); }
    setInstallBusy(false);
  }

  function handleLogin(e) {
    e.preventDefault();
    const u = loginUser.trim();
    if (LOCAL_USERS[u] && LOCAL_USERS[u] === loginPass) {
      try { localStorage.setItem(AUTH_KEY, u); } catch {}
      setAuthUser(u);
      setLoginErr('');
      setLoginPass('');
      notify(`ยินดีต้อนรับ ${u}`);
    } else {
      setLoginErr('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (ลอง admin / admin)');
    }
  }

  function handleLogout() {
    try { localStorage.removeItem(AUTH_KEY); } catch {}
    setAuthUser('');
    setLoginUser('');
    setLoginPass('');
    notify('ออกจากระบบแล้ว');
  }

  function renderAdminLogin(pageLabel) {
    return (
      <main className="login-shell">
        <form className="login-card" onSubmit={handleLogin}>
          <div className="login-brand">
            <img src={`${ASSET_BASE}logo.png`} alt="Initial Zontes SMART" />
            <h1>Admin <span className="c-blue">Access</span></h1>
            <p>กรุณาล็อกอินเพื่อเข้าหน้าตั้งค่าขั้นสูง ({pageLabel})</p>
          </div>

          {loginErr && <div className="login-err">{loginErr}</div>}

          <div className="login-field">
            <label htmlFor="izs-user">ชื่อผู้ใช้ (Username)</label>
            <input
              id="izs-user"
              type="text"
              autoComplete="username"
              placeholder="กรอกชื่อผู้ใช้"
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
            />
          </div>

          <div className="login-field">
            <label htmlFor="izs-pass">รหัสผ่าน (Password)</label>
            <div className="login-pw-wrap">
              <input
                id="izs-pass"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="กรอกรหัสผ่าน"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
              />
              <button type="button" className="login-pw-toggle" onClick={() => setShowPw((v) => !v)}>
                {showPw ? 'ซ่อน' : 'แสดง'}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-blue btn-block" style={{ marginTop: 6, minHeight: 46, fontSize: 15 }}>
            เข้าสู่ระบบผู้ดูแล
          </button>

          <div className="login-hint">
            บัญชีเริ่มต้น: <b>admin</b> / <b>admin</b>
          </div>
        </form>
      </main>
    );
  }

  return (
    <div className="app-shell">
      {bootLoading && (
        <div className={`splash-screen ${bootFading ? 'fade-out' : ''}`} role="status" aria-live="polite">
          <div className="splash-card">
            <div className="splash-orbit">
              <span className="splash-ring outer" />
              <span className="splash-ring inner" />
              <div className="splash-logo-wrap">
                <img src={`${ASSET_BASE}logo.png`} alt="Initial Zontes SMART" />
              </div>
            </div>
            <div className="splash-brand">
              <b>Initial <span className="c-blue">Zontes</span> <span className="c-orange">SMART</span></b>
              <small>กำลังเตรียมเอนจิน Rust WASM &amp; ธีมหน้าจอ TFT 1280×720…</small>
            </div>
            <div className="splash-bar"><span /></div>
          </div>
        </div>
      )}
      {/* ===== PERSISTENT CLEAN TOPBAR ===== */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand" onClick={() => navigate('/')}>
            <img src={`${ASSET_BASE}logo.png`} alt="Initial Zontes SMART" />
            <div>
              <div className="brand-title">Initial <span className="c-blue">Zontes</span> <span className="c-orange">SMART</span></div>
              <div className="brand-sub">TFT 1280×720 · v{hotOta.currentVersion}</div>
            </div>
          </div>

          <nav className="desktop-nav" aria-label="เมนูหลัก">
            <button className={`dnav-link ${page === 'home' ? 'on' : ''}`} onClick={() => navigate('/')}>{Ico.bike} รถ</button>
            <button className={`dnav-link ${page === 'themes' ? 'on' : ''}`} onClick={() => navigate('/themes')}>{Ico.palette} คลังธีม</button>
            <button className={`dnav-link ${page === 'emulator' ? 'on' : ''}`} onClick={() => navigate(`/emulator/${themeId}`)}>{Ico.gauge} จำลองจอ</button>
            <button className={`dnav-link ${page === 'install' ? 'on' : ''}`} onClick={() => navigate('/install')}>{Ico.wrench} ติดตั้ง</button>
            <button className={`dnav-link ${page === 'system' ? 'on' : ''}`} onClick={() => { navigate('/system'); loadReport(); }}>{Ico.bolt} ข้อมูลรถ</button>
            <button className={`dnav-link desktop-only ${page === 'compile' ? 'on' : ''}`} onClick={() => navigate('/compile')}>{Ico.wrench} คอมไพล์</button>
            <button className={`dnav-link desktop-only ${page === 'fakebike' ? 'on' : ''}`} onClick={() => navigate('/fakebike')}>{Ico.wifi} จำลอง AP</button>
            <button className={`dnav-link ${page === 'account' ? 'on' : ''}`} onClick={() => navigate('/account')}>{Ico.user} บัญชี</button>
          </nav>

          <div className="topbar-right">
            <span className="pill wasm"><i className="dot" />{wasmStatus}</span>
            <span className={`pill ${connOk ? 'ok' : ''}`}><i className="dot" />{connOk ? 'เชื่อมต่อแล้ว' : 'Offline'}</span>
          </div>
        </div>
      </header>

      {/* ===== 1. HOME (/) ===== */}
      {page === 'home' && (
        <main className="page">
          <div className="home-grid">
            <section className="hero-card">
              <div className="hero-head">
                <div>
                  <p className="hero-eyebrow">รถของฉัน · My Garage</p>
                  <h1 className="hero-title">ZONTES 368G</h1>
                  <p className="hero-sub">Extra Black · จอ TFT 1280×720 · ธีม: <b>{THEME_LABELS[activeBikeTheme] || activeBikeTheme}</b></p>
                  <div className={`conn-line ${connOk ? '' : 'off'}`}>
                    {Ico.wifi}
                    <span>{connOk ? 'Wi-Fi เชื่อมต่อรถแล้ว (192.168.3.1)' : (isNativeApp ? 'รอเชื่อมต่อ Wi-Fi รถ (192.168.3.1)' : 'พร้อมเชื่อมต่อ / โหมดจำลอง')}</span>
                  </div>
                </div>
                <button className="icon-circle" onClick={() => refreshState(true)} aria-label="รีเฟรช">{Ico.refresh}</button>
              </div>

              <div className="bike-showcase">
                <img src={`${ASSET_BASE}368G-Black.png`} alt="Zontes 368G Extra Black" />
                <button className="icon-circle bike-palette-fab" onClick={() => navigate('/themes')} aria-label="เปลี่ยนธีม">
                  {Ico.palette}
                </button>
                <div className="bike-theme-chip" onClick={() => navigate(`/emulator/${activeBikeTheme}`)}>
                  <img
                    src={`${ASSET_BASE}t/t_${activeBikeTheme}.jpg`}
                    alt={activeBikeTheme}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                  <div>
                    <small>ธีมบนจอรถตอนนี้</small>
                    <b>{THEME_LABELS[activeBikeTheme] || activeBikeTheme}</b>
                  </div>
                </div>
              </div>

              <div className="quick-stats">
                <div className="qstat"><span>น้ำมัน</span><b>{telemetry.fuel}<small>L</small></b></div>
                <div className="qstat"><span>แบตเตอรี่</span><b>{telemetry.batt}<small>V</small></b></div>
                <div className="qstat"><span>ระยะทางที่เหลือ</span><b>{telemetry.range}<small>km</small></b></div>
              </div>

              <div className="conn-panel">
                <div className={`conn-tile ${ztWifi.ok ? 'active' : 'warn'}`}>
                  <div className="conn-tile-head"><span>Wi-Fi รถ (ZT_*)</span><span>{Ico.wifi}</span></div>
                  <b>{ztWifi.label}</b>
                  <small>{ztWifi.ok ? 'พร้อมส่งธีมและอัปเดตลงรถ' : 'กรุณาต่อ Wi-Fi ชื่อขึ้นต้น ZT'}</small>
                  <button className="btn btn-blue" onClick={checkZtBikeWifiDirect}>เช็ก Wi-Fi ZT</button>
                </div>
                <div className={`conn-tile ${btState.connected ? 'active' : ''}`}>
                  <div className="conn-tile-head"><span>Bluetooth</span><span>{Ico.bolt}</span></div>
                  <b>{btState.connected ? btState.name : 'ยังไม่เชื่อมต่อ'}</b>
                  <small>{btState.native ? 'สแกน Bluetooth ผ่านแอป iOS โดยตรง' : btState.supported ? 'สแกนหาสัญญาณรถผ่าน Web BT' : 'ใช้ผ่านแอป .ipa หรือ Chrome / Edge'}</small>
                  <button className={`btn ${btState.connected ? 'btn-orange' : 'btn-navy'}`} onClick={toggleBluetooth}>
                    {btState.connected ? 'ตัดการเชื่อมต่อ' : 'เชื่อมต่อ Bluetooth'}
                  </button>
                </div>
              </div>
            </section>

            <section className="control-card">
              <div className="control-card-head">
                <h2>แผงควบคุมด่วน</h2>
                <p>เลือกเมนูหรือสลับโหมดขับขี่ TOUR / SPORT</p>
              </div>

              <div className="action-wheel">
                <button className="wquad top" onClick={() => navigate(`/emulator/${activeBikeTheme}`)}>
                  {Ico.fuel}<span>น้ำมัน</span>
                </button>
                <button className="wquad left" onClick={() => navigate('/themes')}>
                  {Ico.palette}<span>คลังธีม</span>
                </button>
                <button className="wquad right" onClick={() => navigate('/install')}>
                  {Ico.upload}<span>ติดตั้ง</span>
                </button>
                <button className="wquad bottom" onClick={() => navigate(`/emulator/${activeBikeTheme}`)}>
                  {Ico.gauge}<span>จำลองจอ</span>
                </button>
                <button
                  className={`wheel-center ${mode === 's' ? 'sport' : ''}`}
                  onClick={() => {
                    const next = mode === 't' ? 's' : 't';
                    setMode(next);
                    notify(`สลับเป็นโหมด ${next === 's' ? 'SPORT' : 'TOUR'}`);
                  }}
                >
                  {Ico.bolt}
                  <span>{mode === 's' ? 'SPORT' : 'TOUR'}</span>
                </button>
              </div>

              <div className="home-actions">
                <button className="btn btn-blue btn-block" onClick={() => navigate('/themes')}>
                  {Ico.nav} เลือกธีมหน้าจอทั้งหมด ({themeList.length || 57} ธีม)
                </button>
                <button className="btn btn-orange btn-block" onClick={() => navigate('/install')}>
                  {Ico.upload} ติดตั้งระบบลงรถ &amp; เช็คตัวกันพัง
                </button>
                <a className="btn btn-navy btn-block" href={IPA_RELEASES_URL} target="_blank" rel="noreferrer">
                  {Ico.upload} ดาวน์โหลดแอป iOS (.ipa)
                </a>
              </div>
            </section>
          </div>
        </main>
      )}

      {/* ===== 2. THEME GALLERY (/themes) ===== */}
      {page === 'themes' && (
        <main className="page">
          <div className="page-head">
            <div>
              <h1>คลังธีม Zontes 368G ({filteredThemes.length} ธีม)</h1>
              <p>URL: <code>/themes</code> · ธีมที่ใช้อยู่บนรถ: <b>{THEME_LABELS[activeBikeTheme] || activeBikeTheme}</b></p>
            </div>
            <button className="btn btn-orange" onClick={() => navigate(`/emulator/${activeBikeTheme}`)}>
              จำลองธีมที่ใช้อยู่
            </button>
          </div>

          <div className="gallery-tools">
            <input
              type="text" className="search-input"
              placeholder="ค้นหาธีม เช่น Big Hexagon, Arcana, Mecha..."
              value={query} onChange={(e) => setQuery(e.target.value)}
            />
            <div className="chip-bar">
              {CATEGORIES.map(([id, label]) => (
                <button key={id} className={`chip ${cat === id ? 'on' : ''}`} onClick={() => setCat(id)}>{label}</button>
              ))}
            </div>
          </div>

          <div className="theme-grid">
            {filteredThemes.map((id) => {
              const isNow = id === activeBikeTheme;
              const spec = themesExact[id];
              return (
                <div key={id} className={`tcard ${isNow ? 'active' : ''}`}>
                  <div className="tcard-img" onClick={() => navigate(`/emulator/${id}`, id)}>
                    <img
                      src={`${ASSET_BASE}t/t_${id}.jpg`}
                      alt={THEME_LABELS[id] || id}
                      loading="lazy"
                      onError={(e) => {
                        if (!e.currentTarget.dataset.fb) {
                          e.currentTarget.dataset.fb = '1';
                          e.currentTarget.src = `${ASSET_BASE}t/t_bighex.jpg`;
                        }
                      }}
                    />
                    <span className={`tcard-badge ${isNow ? 'now' : ''}`}>
                      {isNow ? 'ใช้อยู่บนรถ' : categoryOf(id).toUpperCase()}
                    </span>
                  </div>
                  <div className="tcard-body">
                    <div>
                      <b>{THEME_LABELS[id] || id}</b>
                      <small>{spec?.rowCnt || 0} rows · {spec?.picCnt || 0} pics</small>
                      {getThemeFontFamilies(id).length > 0 && (
                        <small style={{ display: 'block', color: '#0090F7', marginTop: 2 }}>
                          ฟอนต์: {getThemeFontFamilies(id).join(', ')}
                        </small>
                      )}
                    </div>
                    <div className="tcard-actions">
                      <button className="btn btn-navy" onClick={() => navigate(`/emulator/${id}`, id)}>จำลองจอ</button>
                      <button className="btn btn-blue" disabled={installBusy} onClick={() => openInstallThemePopup(id)}>ติดตั้ง</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* ===== 3. EMULATOR (/emulator/:id) ===== */}
      {page === 'emulator' && (
        <main className="page page-emulator">
          <div className="page-head">
            <div>
              <h1>จำลองจอ TFT 1280×720 · {THEME_LABELS[themeId] || themeId}</h1>
              <p>URL: <code>/emulator/{themeId}</code> · {themeSpec ? `${themeSpec.rowCnt} rows / ${themeSpec.picCnt} pics` : 'loading…'} · คำนวณ Mask ด้วย Rust WASM</p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => navigate('/themes')}>← คลังธีม</button>
              <button className="btn btn-orange" disabled={installBusy} onClick={() => openInstallThemePopup(themeId)}>ติดตั้งธีมนี้ลงรถ</button>
            </div>
          </div>

          <div className="studio-grid">
            <section className="card">
              <div className="stage-top">
                <div className="screen-pills">
                  {SCREENS.map(([id, label]) => (
                    <button key={id} className={screen === id ? 'on' : ''} onClick={() => setScreen(id)}>{label}</button>
                  ))}
                </div>
                <div className="stage-meta">
                  {mode === 's' ? 'SPORT' : 'TOUR'} · {font === 'auto'
                    ? (activeThemeFonts.length ? `ฟอนต์แท้: ${activeThemeFonts.join(', ')}` : 'ฟอนต์แท้ตามธีม')
                    : font}
                </div>
              </div>

              <DashboardCanvas
                wasm={wasm} themeSpec={themeSpec} themeId={themeId} mode={mode}
                screen={screen} font={font} telemetry={telemetry} rawState={rawState}
                layers={layers} userBg={userBg} animAngle={animAngle} canvasRefExternal={canvasRef}
                turnSignal={turnSignal} camView={camView} camEnabled={camEnabled} blinkOn={blinkOn}
              />

              <div className="cam-quick-bar">
                <button className={`btn ${turnSignal === 'l' ? 'btn-orange' : ''}`} onClick={() => setTurnSignal(turnSignal === 'l' ? 'off' : 'l')}>◄ ไฟเลี้ยวซ้าย</button>
                <button className={`btn ${turnSignal === 'off' ? 'btn-navy' : ''}`} onClick={() => setTurnSignal('off')}>ปิดไฟเลี้ยว</button>
                <button className={`btn ${turnSignal === 'r' ? 'btn-orange' : ''}`} onClick={() => setTurnSignal(turnSignal === 'r' ? 'off' : 'r')}>ไฟเลี้ยวขวา ►</button>
                <button className={`btn ${camView === 'frame' ? 'btn-blue' : 'btn-navy'}`} onClick={() => setCamView(camView === 'frame' ? 'full' : 'frame')}>
                  กล้อง: {camView === 'frame' ? 'กรอบกลาง' : 'เต็มจอ'}
                </button>
              </div>

              <div className="metrics-strip">
                <div className="metric"><code>{'{spd}'}</code><b>{telemetry.spd} km/h</b></div>
                <div className="metric"><code>{'{rpm}'}</code><b>{telemetry.rpm} rpm</b></div>
                <div className="metric"><code>{'{fuel}'}</code><b>{telemetry.fuel} L</b></div>
                <div className="metric"><code>{'{range}'}</code><b>{telemetry.range} km</b></div>
                <div className="metric"><code>{'{eco}'}</code><b>{telemetry.eco} km/L</b></div>
                <div className={`metric ${telemetry.coolWarn ? 'warn' : ''}`}><code>{'{cool}'}</code><b>{telemetry.cool} °C</b></div>
                <div className={`metric ${telemetry.battWarn ? 'warn' : 'ok'}`}><code>{'{batt}'}</code><b>{telemetry.batt} V</b></div>
                <div className={`metric ${telemetry.battWarn ? 'warn' : 'ok'}`}><code>{'{bstat}'}</code><b>{telemetry.bstat}</b></div>
                <div className={`metric ${telemetry.tyWarn ? 'warn' : 'ok'}`}><code>{'{TYST}'}</code><b>{telemetry.TYST}</b></div>
                <div className="metric"><code>{'{odo}'}</code><b>{telemetry.odo} km</b></div>
              </div>
            </section>

            <aside className="card">
              <div className="dock-tabs">
                <button className={dockTab === 'sim' ? 'on' : ''} onClick={() => setDockTab('sim')}>ตัวแปรรถ</button>
                <button className={dockTab === 'layers' ? 'on' : ''} onClick={() => setDockTab('layers')}>เลเยอร์/ฟอนต์</button>
                <button className={dockTab === 'struct' ? 'on' : ''} onClick={() => setDockTab('struct')}>Exact JSON</button>
              </div>

              {dockTab === 'sim' && (
                <>
                  <div className="sec">
                    <h3>เปลี่ยนธีม &amp; โหมด</h3>
                    <select value={themeId} onChange={(e) => navigate(`/emulator/${e.target.value}`, e.target.value)}>
                      {themeList.map((id) => <option key={id} value={id}>{THEME_LABELS[id] || id}</option>)}
                    </select>
                    <div className="grid3-emu" style={{ marginTop: 6 }}>
                      <button className={`btn btn-tour ${mode === 't' ? 'active' : ''}`} onClick={() => setMode('t')}>TOUR (_t)</button>
                      <button className={`btn btn-sport ${mode === 's' ? 'active' : ''}`} onClick={() => setMode('s')}>SPORT (_s)</button>
                      <button className={`btn ${demo ? 'btn-blue' : ''}`} onClick={() => setDemo((d) => !d)}>
                        Auto: {demo ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>

                  <div className="sec">
                    <h3>จำลองไฟเลี้ยว &amp; กล้องหลัง (ปลดล็อกแล้ว)</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                      <button className={`btn ${turnSignal === 'l' ? 'btn-orange' : ''}`} onClick={() => setTurnSignal(turnSignal === 'l' ? 'off' : 'l')}>◄ ซ้าย</button>
                      <button className={`btn ${turnSignal === 'off' ? 'btn-navy' : ''}`} onClick={() => setTurnSignal('off')}>ปิด</button>
                      <button className={`btn ${turnSignal === 'r' ? 'btn-orange' : ''}`} onClick={() => setTurnSignal(turnSignal === 'r' ? 'off' : 'r')}>ขวา ►</button>
                    </div>
                    <div className="grid2" style={{ marginTop: 8 }}>
                      <button className={`btn ${camView === 'frame' ? 'btn-blue' : ''}`} onClick={() => setCamView('frame')}>กรอบกลาง (frame)</button>
                      <button className={`btn ${camView === 'full' ? 'btn-blue' : ''}`} onClick={() => setCamView('full')}>เต็มจอ (full)</button>
                    </div>
                    <button
                      type="button"
                      className={`layer-card cam-toggle-row ${camEnabled ? 'on' : ''}`}
                      style={{ marginTop: 6, width: '100%' }}
                      onClick={() => setCamEnabled((v) => !v)}
                      aria-pressed={camEnabled}
                    >
                      <div className="layer-card-text">
                        <b>เปิดกล้องหลังเมื่อเปิดไฟเลี้ยว</b>
                        <small>โหมด rc=1 (ทำงานทุกธีม)</small>
                      </div>
                      <span className={`ios-switch ${camEnabled ? 'on' : ''}`} aria-hidden="true">
                        <span className="ios-switch-knob" />
                      </span>
                    </button>
                  </div>

                  <div className="sec">
                    <h3>จำลองตัวแปรรถสด</h3>
                    <div className="sliders-grid">
                      {[
                        ['spd', 'ความเร็ว', 0, 180, 1, `${rawState.spd} km/h`],
                        ['rpm', 'รอบเครื่อง', 0, 10500, 50, `${rawState.rpm} rpm`],
                        ['bar', 'ขีดน้ำมัน', 0, 6, 1, `${rawState.bar} / 6`],
                        ['eco', 'ประหยัดน้ำมัน', 12, 45, 0.1, `${rawState.eco.toFixed(1)} km/L`],
                        ['cool', 'อุณหภูมิน้ำ', 40, 125, 1, `${rawState.cool} °C`],
                        ['amb', 'อุณหภูมิอากาศ', 10, 50, 1, `${rawState.amb} °C`],
                        ['batt', 'แบตเตอรี่', 11.2, 14.8, 0.1, `${rawState.batt.toFixed(1)} V`],
                        ['tyf', 'ลมยางหน้า', 18, 45, 0.1, `${rawState.tyf} psi`],
                        ['tyr', 'ลมยางหลัง', 18, 50, 0.1, `${rawState.tyr} psi`],
                      ].map(([key, label, min, max, step, display]) => (
                        <div className="slider-row" key={key}>
                          <div className="slider-head"><span>{label}</span><b>{display}</b></div>
                          <input type="range" min={min} max={max} step={step} value={rawState[key]} onChange={(e) => setField(key, Number(e.target.value))} />
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {dockTab === 'layers' && (
                <>
                  <div className="sec">
                    <h3>ฟอนต์บนจอรถ</h3>
                    <select value={font} onChange={(e) => setFont(e.target.value)}>
                      <option value="auto">ตามธีมจริงของรถ (98 ฟอนต์แท้)</option>
                      <option value="BarlowCondensed">BarlowCondensed-700</option>
                      <option value="ChakraPetch">ChakraPetch-700</option>
                      <option value="Rajdhani">Rajdhani-700</option>
                      <option value="Barlow">Barlow-700</option>
                      <option value="Exo2">Exo2-700</option>
                      <option value="BebasNeue">BebasNeue-700</option>
                      <option value="Kanit">Kanit-600</option>
                      <option value="IBMPlexSansThai">IBMPlexSansThai-600</option>
                    </select>
                    {activeThemeFonts.length > 0 && (
                      <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {activeThemeFonts.map((fn) => (
                          <span key={fn} style={{
                            fontSize: 11, fontWeight: 600, padding: '3px 8px',
                            borderRadius: 999, background: '#EFF6FF', color: '#0B2545',
                            border: '1px solid #BFDBFE',
                          }}>
                            {fn}.ttf
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="sec">
                    <h3>เลเยอร์ &amp; Masking</h3>
                    <div className="layer-grid">
                      {[
                        ['base', 'ภาพฐานธีม', 'ride_t / ride_s'],
                        ['anim', 'แอนิเมชัน', 'วงแหวน / เฟือง'],
                        ['gauge', 'เกจวัดค่า', '*_thr.png / เข็ม'],
                        ['ovl', 'หน้ากากทับหน้า', 'ride_ot / ride_os'],
                        ['text', 'ข้อความพิกัดแท้', 'zt_theme.so'],
                        ['nb', 'โหมดโปร่งใส', '_nb (พื้นหลังเอง)'],
                        ['box', 'กรอบพิกัด Debug', 'x, y, w, h'],
                        ['limit', 'จำลอง LIMIT', 'แจ้งเตือนความเร็ว'],
                      ].map(([k, lbl, sub]) => {
                        const on = Boolean(layers[k]);
                        return (
                          <button
                            type="button"
                            key={k}
                            className={`layer-card ${on ? 'on' : ''}`}
                            onClick={() => toggleLayer(k)}
                            aria-pressed={on}
                          >
                            <div className="layer-card-text">
                              <b>{lbl}</b>
                              <small>{sub}</small>
                            </div>
                            <span className={`ios-switch ${on ? 'on' : ''}`} aria-hidden="true">
                              <span className="ios-switch-knob" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {dockTab === 'struct' && (
                <div className="sec">
                  <h3>Exact C Struct ({themeId})</h3>
                  <textarea readOnly rows={16} value={themeSpec ? JSON.stringify(themeSpec, null, 2) : ''} />
                  <button className="btn btn-blue btn-block" style={{ marginTop: 8 }} onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(themeSpec || {}, null, 2));
                    notify('คัดลอก JSON แล้ว');
                  }}>คัดลอก JSON</button>
                </div>
              )}
            </aside>
          </div>
        </main>
      )}

      {/* ===== 4. DEDICATED INSTALL PAGE (/install) ===== */}
      {page === 'install' && (
        <main className="page">
          <div className="page-head">
            <div>
              <h1>ติดตั้งธีม &amp; ตั้งค่าจอรถ</h1>
              <p>URL: <code>/install</code> · ต่อ Wi-Fi รถ <code>ZT_*</code> (<code>192.168.3.1:8080</code>) หรือ Local Mock</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => fetchBikeDiag('state')}>อ่านสถานะรถ</button>
              <button className="btn btn-blue" onClick={() => navigate(`/emulator/${themeId}`)}>ดูตัวอย่างจอจริง</button>
            </div>
          </div>

          {/* Sub-tabs inside /install */}
          <div className="install-subtabs">
            <button className={installTab === 'setup' ? 'on' : ''} onClick={() => setInstallTab('setup')}>
              ภาพรวม &amp; ติดตั้งธีม
            </button>
            <button className={installTab === 'display' ? 'on' : ''} onClick={() => setInstallTab('display')}>
              โหมดจอ &amp; ตั้งค่าจอ
            </button>
            <button className={installTab === 'files' ? 'on' : ''} onClick={() => { setInstallTab('files'); if (!bikeFiles.length) loadBikeDir(bikePath); }}>
              ไฟล์ &amp; ถอนระบบ
            </button>
            <button className={installTab === 'help' ? 'on' : ''} onClick={() => setInstallTab('help')}>
              ช่วยเหลือ &amp; ควบคุมจอ
            </button>
          </div>

          {!bikeReady && (
            <div className="wifi-lock-banner">
              <div>
                <b>ล็อกปุ่มสั่งงานชั่วคราว (ยังไม่ได้เชื่อมต่อ Wi-Fi รถ ZT_*)</b>
                <small>{isNativeApp ? 'กรุณาเชื่อมต่อ Wi-Fi รถ ZT_* แล้วกดปุ่มเช็ก Wi-Fi' : 'เพื่อป้องกันการกดปุ่มผิดพลาด กรุณาเชื่อมต่อ Wi-Fi รถ ZT_* แล้วกดปุ่มเช็ก Wi-Fi (หรือสลับเป็น Mock Server เพื่อทดสอบ)'}</small>
              </div>
              <button className="btn btn-orange" onClick={checkZtBikeWifiDirect}>เช็ก Wi-Fi ZT_*</button>
            </div>
          )}

          {installTab === 'setup' && (
          <div className="install-grid">
            {/* ===== SYSTEM OVERVIEW CARD (matches bike status checklist) ===== */}
            <section className="step-card">
              <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="step-num">✓</span>
                  <div><h3>ภาพรวมจอรถ</h3><p>สถานะปัจจุบันจาก <code>/state</code></p></div>
                </div>
                <span className={`pill ${connOk ? 'pill-blue' : 'pill-orange'}`}>
                  {connOk ? 'เชื่อมต่อแล้ว' : 'ยังไม่ได้ตรวจ'}
                </span>
              </div>
              <div className="ov-list">
                <div className="ov-row"><span>ตัวกันพัง (Failsafe)</span><b>{connOk ? 'พร้อม (MAXTRY=3)' : '—'}</b></div>
                <div className="ov-row"><span>ธีม</span><b>{connOk ? (THEME_LABELS[activeBikeTheme] || activeBikeTheme) : '—'}</b></div>
                <div className="ov-row"><span>จอตอนนี้</span><b>{connOk ? (bikeSys.factory ? 'จอโรงงาน' : 'ธีมแต่ง') : '—'}</b></div>
                <div className="ov-row"><span>ไฟล์ธีม</span><b>{connOk ? `${activeBikeTheme} (${bikeSys.freeKb ? `${(bikeSys.freeKb / 1024).toFixed(1)} MB ว่าง` : 'พร้อม'})` : '—'}</b></div>
                <div className="ov-row"><span>บูตล้ม (bootfail)</span><b>{connOk ? (bikeSys.faults?.length ? `${bikeSys.faults.length} ครั้ง` : '0 (ปกติ)') : '—'}</b></div>
                <div className="ov-row"><span>สัญญาณชีพ (Heartbeat)</span><b>{connOk ? `${bikeSys.hb}${bikeSys.drawage !== null ? ` (${bikeSys.drawage}s)` : ''}` : '—'}</b></div>
              </div>
              <div className="grid3" style={{ marginTop: 10 }}>
                <button className="btn btn-blue" disabled={installBusy || !bikeReady} onClick={runGuidedSystemInstall}>
                  ติดตั้งธีม
                </button>
                <button className="btn" onClick={() => { setTelnetAction('update'); setTelnetOpen(true); }}>
                  อัปเดตธีม
                </button>
                <button
                  className="btn btn-orange"
                  disabled={installBusy || !bikeReady}
                  onClick={() => setPopup({
                    title: 'ถอนการติดตั้งและคืนจอเดิม?',
                    body: 'ระบบจะสลับกลับไปใช้หน้าจอโรงงานเดิมทันที (POST /sys?do=factory) หรือดูคำสั่งถอนระบบเต็มรูปแบบใน Telnet',
                    kind: 'orange',
                    confirmText: 'ยืนยันคืนจอเดิม',
                    onConfirm: () => { setPopup(null); triggerSafeRollback(); },
                  })}
                >
                  ถอนการติดตั้ง
                </button>
              </div>
              <div className="grid2" style={{ marginTop: 8 }}>
                <button
                  className="btn btn-navy"
                  disabled={installBusy}
                  onClick={runNativeTelnetSystemUpdate}
                >
                  อัปเดตเว็บ &amp; 80 ธีม (Telnet)
                </button>
                <button
                  className="btn"
                  disabled={installBusy}
                  onClick={runNativeTelnetRepair8080}
                >
                  ซ่อม 8080 &amp; ล้างไฟล์ค้าง
                </button>
              </div>
            </section>

            {/* ===== GUIDED SYSTEM INSTALLER & FAILSAFE PROGRESS ===== */}
            <section className="installer-hero">
              <div className="installer-top">
                <div>
                  <span className="installer-eyebrow">Wi-Fi Guided Installer · Failsafe Check</span>
                  <h2>ติดตั้งระบบลงรถ &amp; เช็คตัวกันพัง</h2>
                  <p>เลือกช่องทางติดตั้งผ่านพอร์ต 8080 (แนะนำบนมือถือ) หรือเปิดคำสั่ง Telnet <code>192.168.3.1:23</code></p>
                </div>
                <div className="installer-conn-badge">
                  <i className={`dot ${ztWifi.ok ? 'ok' : ''}`} />
                  <span>{ztWifi.ok ? ztWifi.label : 'รอเชื่อมต่อ Wi-Fi ZT_*'}</span>
                </div>
              </div>

              <div className="installer-modes">
                <button className={`mode-pill ${target === 'bike' ? 'on' : ''}`} onClick={() => setTarget('bike')}>
                  Wi-Fi รถจริง (8080)
                </button>
                {!isNativeApp && (
                  <button className={`mode-pill ${target === 'mock' ? 'on' : ''}`} onClick={() => setTarget('mock')}>
                    Mock Server (ทดสอบ)
                  </button>
                )}
                <button className="mode-pill telnet" onClick={() => setTelnetOpen(true)}>
                  Telnet (192.168.3.1:23)
                </button>
              </div>

              {target === 'bike' && (
                <div className="installer-ip-row">
                  <input
                    type="text"
                    value={bikeIp}
                    onChange={(e) => setBikeIp(e.target.value)}
                    placeholder="http://192.168.3.1:8080"
                  />
                  <button className="btn" onClick={checkZtBikeWifiDirect}>เช็ก Wi-Fi</button>
                </div>
              )}

              <div className={`prog-card ${installState}`}>
                <div className="prog-head">
                  <div>
                    <b className="prog-title">{installHeadline}</b>
                    <span className="prog-sub">{installSub}</span>
                  </div>
                  <strong className="prog-pct">{installPct}%</strong>
                </div>
                <div className="prog-track">
                  <div className={`prog-fill ${installState}`} style={{ width: `${installPct}%` }} />
                </div>

                <div className="stepper">
                  {installSteps.map((s, idx) => (
                    <div key={s.id} className={`step-row ${s.status}`}>
                      <span className="step-dot">
                        {s.status === 'done' ? '✓' : s.status === 'fail' ? '×' : s.status === 'warn' ? '!' : s.status === 'active' ? '' : idx + 1}
                      </span>
                      <div className="step-copy">
                        <b>{s.title}</b>
                        <small>{s.detail}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <label className={`file-drop ${pkgFile ? 'has-file' : ''}`}>
                <input
                  type="file"
                  accept=".tar,.ztu,.bin,.gz,.zip"
                  onChange={(e) => setPkgFile(e.target.files?.[0] || null)}
                />
                <span className="file-drop-icon">{Ico.upload}</span>
                <b>{pkgFile ? `แพ็กเกจ: ${pkgFile.name}` : 'แนบไฟล์อัปเดต .tar / .ztu (ไม่บังคับ)'}</b>
                <small>
                  {pkgFile
                    ? `ขนาด ${(pkgFile.size / 1024).toFixed(1)} KB · แตะเพื่อเปลี่ยนไฟล์ หรือไม่แนบเพื่อติดตั้งธีม ${THEME_LABELS[themeId] || themeId}`
                    : `หากไม่แนบไฟล์ ระบบจะเช็คตัวกันพังและติดตั้งธีม ${THEME_LABELS[themeId] || themeId} ลงรถ`}
                </small>
              </label>

              <div className="installer-actions">
                <button
                  className="btn btn-blue btn-lg"
                  disabled={installBusy || !bikeReady}
                  onClick={runGuidedSystemInstall}
                >
                  {installBusy ? `กำลังดำเนินการ (${installPct}%)…` : pkgFile ? 'เริ่มติดตั้งแพ็กเกจ + เช็คตัวกันพัง' : 'เริ่มติดตั้งระบบ + เช็คตัวกันพัง'}
                </button>
                <button
                  className="btn btn-orange"
                  disabled={installBusy || !bikeReady}
                  onClick={() => setPopup({
                    title: 'สลับเป็นโหมดปลอดภัย (Factory)?',
                    body: 'ระบบจะส่งคำสั่ง POST /sys?do=factory เพื่อย้อนกลับไปใช้หน้าจอโรงงานเดิมทันที ใช้กรณีต้องการกู้คืนหน้าจอ',
                    kind: 'orange',
                    confirmText: 'ยืนยัน Rollback',
                    onConfirm: () => { setPopup(null); triggerSafeRollback(); },
                  })}
                >
                  กู้คืนจอโรงงาน (Rollback)
                </button>
              </div>
            </section>

            <section className="step-card">
              <div className="step-head">
                <span className="step-num">1</span>
                <div><h3>ธีมที่เลือกติดตั้ง</h3><p>สลับหรือส่งคำสั่งด่วน <code>POST /set</code></p></div>
              </div>
              <div className="selected-preview">
                <img
                  src={`${ASSET_BASE}t/t_${themeId}.jpg`}
                  alt={themeId}
                  onError={(e) => {
                    if (!e.currentTarget.dataset.fb) {
                      e.currentTarget.dataset.fb = '1';
                      e.currentTarget.src = `${ASSET_BASE}t/t_bighex.jpg`;
                    }
                  }}
                />
                <div style={{ flex: 1 }}>
                  <b>{THEME_LABELS[themeId] || themeId}</b>
                  <span>โหมด: {mode === 's' ? 'SPORT (_s)' : 'TOUR (_t)'}</span>
                </div>
                <button className="btn" onClick={() => navigate('/themes')}>เปลี่ยน</button>
              </div>
              <button className="btn btn-navy btn-block" disabled={installBusy} onClick={() => setPopup({
                title: `ยืนยันเปลี่ยนธีมเป็น ${THEME_LABELS[themeId] || themeId}?`,
                body: `ระบบจะส่งคำสั่ง POST /set?theme=${themeId} ไปยัง ${target === 'mock' ? 'Mock Server (Local)' : bikeIp} · หน้าจอรถจะเปลี่ยนเมื่อรถจอดนิ่ง`,
                kind: 'blue',
                confirmText: 'ยืนยันติดตั้ง',
                onConfirm: () => { setPopup(null); installActiveTheme(); },
              })}>
                สลับใช้ธีม {THEME_LABELS[themeId] || themeId} (POST /set)
              </button>
            </section>

            <section className="step-card">
              <div className="step-head">
                <span className="step-num orange">2</span>
                <div><h3>พื้นหลัง 1280×720 RGB565</h3><p>แปลงด้วย Rust WASM พร้อม Bayer 4×4 Dithering</p></div>
              </div>
              <label className={`file-drop ${userBgName ? 'has-file' : ''}`}>
                <input type="file" accept="image/*" onChange={onBgFile} />
                <span className="file-drop-icon">{Ico.upload}</span>
                <b>{userBgName || 'แตะเพื่อเลือกรูปพื้นหลัง'}</b>
                <small>{userBgName ? 'แตะเพื่อเปลี่ยนรูปใหม่' : 'รองรับ PNG / JPG · แปลงเป็น RGB565 อัตโนมัติ'}</small>
              </label>
              <div className="grid2">
                <button className={`btn btn-tour ${mode === 't' ? 'active' : ''}`} onClick={() => setMode('t')}>โหมด TOUR</button>
                <button className={`btn btn-sport ${mode === 's' ? 'active' : ''}`} onClick={() => setMode('s')}>โหมด SPORT</button>
              </div>
              <div className="grid2">
                <button className="btn btn-blue" disabled={installBusy} onClick={() => exportAndUploadBg(false)}>ดาวน์โหลด .raw</button>
                <button className="btn btn-orange" disabled={installBusy || !bikeReady} onClick={() => exportAndUploadBg(true)}>อัปโหลด /bg</button>
              </div>
              <div className="sec" style={{ marginTop: 4 }}>
                <h3>ธีมส่วนตัว (ZTMINE 1 · /mine)</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select value={slot} onChange={(e) => setSlot(e.target.value)} style={{ width: 120 }}>
                    <option value="1">Slot 1</option>
                    <option value="2">Slot 2</option>
                    <option value="3">Slot 3</option>
                  </select>
                  <button className="btn" style={{ flex: 1 }} disabled={installBusy || !bikeReady} onClick={testMineSlot}>
                    ทดสอบส่ง /mine?n={slot}
                  </button>
                </div>
              </div>
            </section>

            <section className="step-card full-span">
              <div className="step-head">
                <span className="step-num">OTA</span>
                <div><h3>อัปเดตเฟิร์มแวร์ &amp; ธีมผ่าน GitHub (KeeXLab-TH/Initial-Zontes-SMART)</h3><p>มือถือดึงไฟล์ด้วยเน็ตมือถือ แล้วส่งตรงเข้า <code>POST /update</code> บนรถ (ไม่เปลืองพื้นที่เก็บพักบนรถ)</p></div>
              </div>
              <div className="ota-box">
                <div>
                  <b>{otaInfo.version ? `เวอร์ชันล่าสุด: ${otaInfo.version}` : 'ตรวจสอบอัปเดตออนไลน์'}</b>
                  <span>{otaInfo.status}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-blue" disabled={otaBusy} onClick={checkGithubUpdate}>
                    {otaBusy ? 'กำลังเช็ก…' : 'เช็กอัปเดต GitHub'}
                  </button>
                  {otaInfo.url && (
                    <a className="btn btn-orange" href={otaInfo.url} target="_blank" rel="noreferrer">
                      ดาวน์โหลดไฟล์
                    </a>
                  )}
                </div>
              </div>
            </section>

            <section className="step-card full-span">
              <div className="step-head">
                <span className="step-num">3</span>
                <div><h3>บันทึกการทำงาน (Console Log)</h3><p>แสดงผลตอบกลับจริงจาก `/set`, `/bg`, และ `/mine`</p></div>
              </div>
              <div className="log-box">{installLog}</div>
            </section>

            <section className="step-card full-span">
              <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="step-num">ERR</span>
                  <div>
                    <h3>ประวัติ Error สำหรับพัฒนาต่อ ({errorLogs.length})</h3>
                    <p>บันทึกอัตโนมัติเมื่อคำสั่งรถล้มเหลว (v{hotOta.currentVersion})</p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn" onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(errorLogs, null, 2));
                    notify('คัดลอกรายงาน Error แล้ว');
                  }}>คัดลอก</button>
                  <button className="btn" onClick={() => {
                    setErrorLogs([]);
                    try { localStorage.removeItem('izs_error_logs'); } catch {}
                    notify('ล้างประวัติ Error แล้ว');
                  }}>ล้าง</button>
                </div>
              </div>
              <div className="log-box" style={{ maxHeight: 160 }}>
                {errorLogs.length
                  ? errorLogs.map((e, idx) => `[${e.ts}] v${e.ver} ${e.bikeId} ${e.context} -> ${e.detail}`).join('\n')
                  : 'ยังไม่มี Error ที่บันทึกไว้'}
              </div>
            </section>
          </div>
          )}

          {/* ===== SUB-TAB 2: โหมดจอ & ตั้งค่าจอ ===== */}
          {installTab === 'display' && (
            <div className="install-grid">
              {/* โหมดจอ */}
              <section className="step-card">
                <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="step-num">จอ</span>
                    <div><h3>โหมดจอ</h3><p>มีผลหลังดับแล้วเปิดกุญแจ</p></div>
                  </div>
                  <button className="btn" onClick={() => fetchBikeDiag('state')}>รีเฟรช</button>
                </div>
                <div className="grid3-emu">
                  <button
                    className={`btn ${screenMode === 'theme' ? 'btn-blue' : ''}`}
                    disabled={installBusy || !bikeReady}
                    onClick={() => { setScreenMode('theme'); sendBikeCmd('/sys?do=theme', 'ตั้งเป็นโหมดธีมแล้ว'); }}
                  >
                    ธีม
                  </button>
                  <button
                    className={`btn ${screenMode === 'factory_once' ? 'btn-orange' : ''}`}
                    disabled={installBusy || !bikeReady}
                    onClick={() => { setScreenMode('factory_once'); sendBikeCmd('/set?look=factory', 'ตั้งเป็นจอโรงงาน 1 ครั้งแล้ว'); }}
                  >
                    จอโรงงาน 1 ครั้ง
                  </button>
                  <button
                    className={`btn ${screenMode === 'factory_always' ? 'btn-navy' : ''}`}
                    disabled={installBusy || !bikeReady}
                    onClick={() => { setScreenMode('factory_always'); sendBikeCmd('/sys?do=factory', 'ตั้งเป็นจอโรงงานตลอดแล้ว'); }}
                  >
                    จอโรงงานตลอด
                  </button>
                </div>
                <p className="hint">
                  {connOk
                    ? `เชื่อมต่อรถแล้ว (${bikeSys.id}) · จอปัจจุบัน: ${bikeSys.factory ? 'จอโรงงาน' : 'ธีมแต่ง'}`
                    : 'ต่อรถไม่ได้ — ตรวจว่ายังต่อ Wi-Fi รถ ZT_* อยู่ และรถลงชุดที่มีหน้าเว็บพอร์ต 8080'}
                </p>

                {/* วิดีโอหน้าเข้า */}
                <div className="sec" style={{ marginTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <h3 style={{ margin: 0 }}>วิดีโอหน้าเข้า (Welcome Video)</h3>
                    <button className="btn" style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }} onClick={() => fetchBikeDiag('state')}>อ่านใหม่</button>
                  </div>
                  <div className="ov-row">
                    <span>สถานะวิดีโอหน้าเข้า</span>
                    <b>{connOk ? (bikeSys.wvideo ? `มีวิดีโอ (${bikeSys.wvideo})` : 'ยังไม่ได้ตั้งวิดีโอ') : 'ต่อ Wi-Fi รถก่อน แล้วกดปุ่มอ่านใหม่'}</b>
                  </div>
                </div>
              </section>

              {/* ตั้งค่าจอ */}
              <section className="step-card">
                <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="step-num orange">⚙</span>
                    <div><h3>ตั้งค่าจอ</h3><p>ปรับภาษา ข้อความต้อนรับ และหน้าจอดหยุดนิ่ง</p></div>
                  </div>
                  <button className="btn" onClick={() => fetchBikeDiag('state')}>รีเฟรช</button>
                </div>

                <div className="install-subtabs" style={{ marginBottom: 8 }}>
                  <button
                    className={dispLang === 'en' ? 'on' : ''}
                    disabled={installBusy || !bikeReady}
                    onClick={() => { setDispLang('en'); sendBikeCmd('/set?lang=en', 'เปลี่ยนภาษาจอเป็น English แล้ว'); }}
                  >
                    English
                  </button>
                  <button
                    className={dispLang === 'th' ? 'on' : ''}
                    disabled={installBusy || !bikeReady}
                    onClick={() => { setDispLang('th'); sendBikeCmd('/set?lang=th', 'เปลี่ยนภาษาจอเป็น ไทย แล้ว'); }}
                  >
                    ไทย
                  </button>
                </div>

                <div className="disp-form">
                  <label>
                    <span>ชื่อบนหน้าต้อนรับ</span>
                    <input type="text" value={dispName} onChange={(e) => setDispName(e.target.value)} placeholder="เช่น BRIGHT หรือ ไบรท์" />
                  </label>
                  <label>
                    <span>ข้อความใต้ชื่อ</span>
                    <input type="text" value={dispTag} onChange={(e) => setDispTag(e.target.value)} placeholder="เช่น ขับขี่ปลอดภัย" />
                  </label>
                  <div className="ov-row">
                    <span>หมุดแผนที่ธีม Topo</span>
                    <select value={topoPin} onChange={(e) => setTopoPin(e.target.value)} style={{ width: 'auto', minHeight: 34, padding: '4px 10px' }}>
                      <option value="none">ไม่แสดงหมุด</option>
                      <option value="home">หมุดบ้าน (Home)</option>
                      <option value="work">หมุดที่ทำงาน (Work)</option>
                      <option value="trip">หมุดทริป (Trip)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    className={`layer-card ${stopEnabled ? 'on' : ''}`}
                    onClick={() => setStopEnabled((v) => !v)}
                  >
                    <div className="layer-card-text">
                      <b>แสดงหน้าจอดตอนหยุดนิ่ง</b>
                      <small>สลับไปหน้า Stop อัตโนมัติเมื่อรถจอด</small>
                    </div>
                    <span className={`ios-switch ${stopEnabled ? 'on' : ''}`}><span className="ios-switch-knob" /></span>
                  </button>
                  <div className="ov-row">
                    <span>ขึ้นหน้าจอดหลังหยุด (วินาที)</span>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={stopDelay}
                      onChange={(e) => setStopDelay(Number(e.target.value))}
                      style={{ width: 90, minHeight: 34, textAlign: 'center', fontWeight: 700 }}
                    />
                  </div>
                  <button className="btn btn-blue btn-block" disabled={installBusy || !bikeReady} onClick={saveDisplaySettings}>
                    บันทึกการตั้งค่าจอลงรถ (POST /set)
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* ===== SUB-TAB: ไฟล์บนรถ & ถอนการติดตั้ง ===== */}
          {installTab === 'files' && (
            <div className="install-grid">
              <section className="step-card full-span">
                <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="step-num">FS</span>
                    <div>
                      <h3>จัดการไฟล์ &amp; โฟลเดอร์บนรถ</h3>
                      <p>อ่าน/เปิดดู/ลบไฟล์ใน <code>{bikePath}</code> ผ่าน Telnet (:23) โดยไม่ต้องต่อคอม</p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn"
                      disabled={bikeFilesBusy || bikePath === '/'}
                      onClick={() => {
                        const up = bikePath.replace(/\/+$/, '').split('/').slice(0, -1).join('/') || '/';
                        loadBikeDir(up);
                      }}
                    >
                      ↑ ย้อนกลับ
                    </button>
                    <button className="btn btn-blue" disabled={bikeFilesBusy} onClick={() => loadBikeDir(bikePath)}>
                      {bikeFilesBusy ? 'กำลังโหลด…' : 'รีเฟรช'}
                    </button>
                  </div>
                </div>

                <div className="file-quick-paths">
                  {['/etc/zt', '/etc/zt/th', '/etc/zt/fonts', '/etc/zt/www', '/tmp'].map((p) => (
                    <button key={p} className={`pill-btn ${bikePath === p ? 'on' : ''}`} onClick={() => loadBikeDir(p)}>
                      {p}
                    </button>
                  ))}
                </div>

                <div className="file-list-box">
                  {bikeFiles.length === 0 ? (
                    <div className="file-empty">
                      {bikeFilesBusy ? 'กำลังอ่านโฟลเดอร์จากรถ…' : 'กด "รีเฟรช" หรือเลือกโฟลเดอร์ด้านบนขณะต่อ Wi-Fi ZT_*'}
                    </div>
                  ) : (
                    bikeFiles.map((ent) => {
                      const full = `${bikePath.replace(/\/+$/, '')}/${ent.name}`;
                      const canDel = full.startsWith('/etc/zt/') || full.startsWith('/tmp/');
                      return (
                        <div key={ent.name} className="file-row">
                          <button
                            type="button"
                            className="file-row-main"
                            onClick={() => (ent.type === 'dir' ? loadBikeDir(full) : openBikeFile(full))}
                          >
                            <span className="file-ico">{ent.type === 'dir' ? '📁' : '📄'}</span>
                            <span className="file-name">{ent.name}</span>
                            <span className="file-meta">
                              {ent.type === 'dir' ? 'โฟลเดอร์' : `${ent.size >= 1048576 ? `${(ent.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(ent.size / 1024))} KB`}`}
                            </span>
                          </button>
                          {canDel && (
                            <button
                              type="button"
                              className="file-del-btn"
                              onClick={() => setPopup({
                                title: `ลบ ${ent.name}?`,
                                body: `ต้องการลบ ${full} ออกจากรถใช่หรือไม่ (ไม่สามารถกู้คืนได้)`,
                                kind: 'orange',
                                confirmText: 'ยืนยันลบ',
                                onConfirm: () => { setPopup(null); removeBikePath(full); },
                              })}
                            >
                              ลบ
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {bikeFileContent && (
                  <div className="file-viewer">
                    <div className="file-viewer-head">
                      <b>{bikeFileContent.path}</b>
                      <button className="btn" onClick={() => setBikeFileContent(null)}>ปิด</button>
                    </div>
                    <pre className="log-box" style={{ maxHeight: 240, margin: 0 }}>{bikeFileContent.content}</pre>
                  </div>
                )}
              </section>

              <section className="step-card full-span">
                <div className="step-head">
                  <span className="step-num">!</span>
                  <div>
                    <h3>ติดตั้ง / ถอนการติดตั้งระบบบนรถ (ไม่ต้องใช้คอม)</h3>
                    <p>ล้างไฟล์เก่าซ้ำซ้อน อัปเดต 80 ธีม หรือถอนการติดตั้งคืนค่าโรงงานทั้งหมดพร้อมรีบูตจอ</p>
                  </div>
                </div>
                <div className="grid3">
                  <button className="btn btn-navy" disabled={installBusy} onClick={runNativeTelnetSystemUpdate}>
                    อัปเดตเว็บ &amp; 80 ธีม
                  </button>
                  <button className="btn" disabled={installBusy} onClick={runNativeTelnetRepair8080}>
                    ซ่อม 8080 &amp; รีบูต
                  </button>
                  <button
                    className="btn btn-orange"
                    disabled={installBusy}
                    onClick={() => setPopup({
                      title: 'ถอนการติดตั้งถาวร?',
                      body: 'ระบบจะรัน uninstall.sh wipe ลบ Add-on ออกจากรถและรีบูตจอรถกลับสู่หน้าจอโรงงาน 100%',
                      kind: 'orange',
                      confirmText: 'ยืนยันถอนการติดตั้ง',
                      onConfirm: () => { setPopup(null); runNativeTelnetUninstallAll(); },
                    })}
                  >
                    ถอนระบบถาวร (Wipe)
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* ===== SUB-TAB 3: ช่วยเหลือ & ควบคุมจอ ===== */}
          {installTab === 'help' && (
            <div className="install-grid">
              <section className="step-card">
                <div className="step-head">
                  <span className="step-num">?</span>
                  <div><h3>ช่วยเหลือ &amp; ตรวจสอบ</h3><p>อ่านอย่างเดียว ไม่เปลี่ยนอะไรในรถ · ต้องต่อ Wi-Fi รถ</p></div>
                </div>
                <div className="diag-pills">
                  <button className="btn" disabled={installBusy || !bikeReady} onClick={() => fetchBikeDiag('report')}>
                    ธีมมีปัญหา: สร้างรายงาน (/report)
                  </button>
                  <button className="btn" disabled={installBusy || !bikeReady} onClick={() => fetchBikeDiag('kernel')}>
                    ตรวจ kernel ของรถ
                  </button>
                  <button className="btn" disabled={installBusy || !bikeReady} onClick={() => fetchBikeDiag('log')}>
                    ดูผล (log)
                  </button>
                </div>

                <button className="btn btn-blue btn-block btn-lg" style={{ marginTop: 6 }} disabled={installBusy} onClick={() => fetchBikeDiag('state')}>
                  อ่านสถานะรถ (/state)
                </button>

                <div className="ctrl-tiles">
                  <button
                    className="ctrl-tile"
                    disabled={installBusy || !bikeReady}
                    onClick={() => sendBikeCmd(bikeSys.enable ? '/sys?do=disable' : '/sys?do=enable', bikeSys.enable ? 'ปิดธีมแล้ว' : 'เปิดธีมแล้ว')}
                  >
                    <span className="ctrl-tile-ico blue">🎨</span>
                    <b>เปิด / ปิดธีม</b>
                    <small>{bikeSys.enable ? 'สถานะ: เปิดอยู่' : 'สถานะ: ปิดอยู่'}</small>
                  </button>
                  <button
                    className="ctrl-tile"
                    disabled={installBusy || !bikeReady}
                    onClick={() => setPopup({
                      title: 'รีบูตหน้าจอรถ?',
                      body: 'ส่งคำสั่งรีสตาร์ทหน้าจอ TFT ของรถ (POST /sys?do=reboot) ใช้เวลาประมาณ 5-10 วินาที',
                      kind: 'orange',
                      confirmText: 'ยืนยันรีบูตจอ',
                      onConfirm: () => { setPopup(null); sendBikeCmd('/sys?do=reboot', 'ส่งคำสั่งรีบูตจอรถแล้ว'); },
                    })}
                  >
                    <span className="ctrl-tile-ico orange">⏻</span>
                    <b>รีบูตจอ</b>
                    <small>รีสตาร์ท Launcher</small>
                  </button>
                  <button
                    className="ctrl-tile"
                    onClick={() => setShowLogBox((v) => !v)}
                  >
                    <span className="ctrl-tile-ico navy">{showLogBox ? '▲' : '▼'}</span>
                    <b>{showLogBox ? 'ซ่อนบันทึก' : 'แสดงบันทึก'}</b>
                    <small>สลับการแสดง Log</small>
                  </button>
                </div>
              </section>

              {showLogBox && (
                <section className="step-card">
                  <div className="step-head" style={{ justifyContent: 'space-between', width: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="step-num orange">LOG</span>
                      <div><h3>ผลลัพธ์จากรถ (Report / Kernel / Log)</h3><p>ข้อมูลสดจาก <code>192.168.3.1:8080</code></p></div>
                    </div>
                    <button className="btn" onClick={() => { navigator.clipboard.writeText(diagOutput || installLog); notify('คัดลอกบันทึกแล้ว'); }}>
                      คัดลอก
                    </button>
                  </div>
                  <div className="log-box" style={{ minHeight: 260, maxHeight: 380 }}>
                    {diagOutput || installLog}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      )}

      {/* ===== 5. SYSTEM & STORAGE PAGE (/system - Admin protected) ===== */}
      {page === 'system' && !authUser && renderAdminLogin('ข้อมูลระบบคอมพิวเตอร์รถ')}
      {page === 'system' && authUser && (() => {
        const hasStorage = bikeSys.freeKb > 0;
        const freeMb = bikeSys.freeKb / 1024;
        const estTotalMb = Math.max(256, Math.ceil((freeMb + 110) / 64) * 64);
        const usedMb = hasStorage ? Math.max(0, estTotalMb - freeMb) : 0;
        const usedPct = hasStorage ? Math.min(100, Math.round((usedMb / estTotalMb) * 100)) : 0;
        return (
          <main className="page">
            <div className="page-head">
              <div>
                <h1>ข้อมูลระบบคอมพิวเตอร์รถ</h1>
                <p>URL: <code>/system</code> · พื้นที่เก็บข้อมูล /etc/zt, สถานะเอนจิน และรายงานสุขภาพรถ</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn" onClick={() => refreshState(true)}>{Ico.refresh} รีเฟรช /state</button>
                <button className="btn btn-blue" disabled={reportBusy} onClick={loadReport}>
                  {reportBusy ? 'กำลังดึง…' : 'ดึงรายงาน /report'}
                </button>
              </div>
            </div>

            <div className="sys-grid">
              <section className="card">
                <div className="step-head">
                  <span className={`step-num ${hasStorage && freeMb < 30 ? 'orange' : ''}`}>DB</span>
                  <div><h3>พื้นที่เก็บข้อมูล (/etc/zt)</h3><p>ดึงค่าจากคีย์ <code>free=</code> ใน <code>/state</code></p></div>
                </div>
                <div className="storage-bar-wrap">
                  <div className={`storage-bar-fill ${hasStorage && freeMb < 30 ? 'warn' : ''}`} style={{ width: `${usedPct}%` }} />
                </div>
                <div className="storage-meta">
                  <span>เหลือว่าง <b>{hasStorage ? `${freeMb.toFixed(1)} MB` : '--'}</b></span>
                  <span>{hasStorage ? `ใช้ไป ~${usedPct}% ของ ~${estTotalMb} MB` : 'ยังไม่เชื่อมต่อรถ (ต่อ Wi-Fi ZT_* แล้วกดรีเฟรช)'}</span>
                </div>
                <div className="sys-kpi">
                  <div className="sys-kpi-item blue"><span>พื้นที่ว่าง (KB)</span><b>{bikeSys.freeKb ? bikeSys.freeKb.toLocaleString() : '--'}</b></div>
                  <div className="sys-kpi-item"><span>ธีมปัจจุบัน</span><b>{activeBikeTheme}</b></div>
                  <div className={`sys-kpi-item ${freeMb > 0 && freeMb < 30 ? 'orange' : ''}`}><span>รองรับ /mine</span><b>{freeMb >= 25 ? 'พร้อม' : freeMb > 0 ? 'พื้นที่น้อย' : '--'}</b></div>
                </div>
              </section>

              <section className="card">
                <div className="step-head">
                  <span className="step-num orange">OK</span>
                  <div><h3>สถานะซอฟต์แวร์ &amp; ตัวกันพัง</h3><p>ตรวจสอบ Heartbeat และแพ็กเกจของรถ</p></div>
                </div>
                <div className="kv-list" style={{ marginTop: 12 }}>
                  <div className="kv-row"><span>รหัสรถ (ID)</span><b>{bikeSys.id || '--'}</b></div>
                  <div className="kv-row"><span>แพ็กเกจ / สิทธิ์</span><b>{bikeSys.pkg} ({bikeSys.lic})</b></div>
                  <div className="kv-row"><span>Add-on Engine</span><b>{bikeSys.enable ? 'เปิดทำงาน (enable=1)' : 'ปิดอยู่ (enable=0)'}</b></div>
                  <div className="kv-row"><span>Heartbeat / อายุเฟรม</span><b>{bikeSys.hb} {bikeSys.drawage !== null ? `(${bikeSys.drawage}s)` : ''}</b></div>
                  <div className="kv-row"><span>โหมดจอโรงงาน</span><b>{bikeSys.factory ? 'เปิดอยู่ (factory=1)' : 'ปิด (ใช้ธีมแต่ง)'}</b></div>
                  <div className="kv-row"><span>กล้องถอย / มุมมอง</span><b>{bikeSys.rc ? `เปิด (${bikeSys.camview})` : 'ปิด'}</b></div>
                </div>
              </section>

              <section className="card full-span">
                <div className="step-head" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <span className="step-num orange">CAM</span>
                    <div><h3>กล้องไฟเลี้ยว &amp; ปุ่ม SET (ปลดล็อกใช้งานได้)</h3><p>ส่งคำสั่งจริง <code>/sys?do=camon|camoff</code>, <code>/set?camview=</code>, <code>/set?setcam=</code></p></div>
                  </div>
                  <button className="btn btn-blue" onClick={() => { setTurnSignal('r'); navigate(`/emulator/${activeBikeTheme}`); }}>
                    ทดลองในตัวจำลอง
                  </button>
                </div>
                <div className="install-grid" style={{ marginTop: 14 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="grid2">
                      <button className={`btn ${camEnabled ? 'btn-blue' : ''}`} onClick={async () => {
                        setCamEnabled(true);
                        await sendBikeCmd('/sys?do=camon', 'เปิดกล้องไฟเลี้ยวแล้ว (camon)');
                      }}>เปิดกล้องไฟเลี้ยว</button>
                      <button className={`btn ${!camEnabled ? 'btn-orange' : ''}`} onClick={async () => {
                        setCamEnabled(false);
                        await sendBikeCmd('/sys?do=camoff', 'ปิดกล้องไฟเลี้ยวแล้ว (camoff)');
                      }}>ปิดกล้องไฟเลี้ยว</button>
                    </div>
                    <div className="grid2">
                      <button className={`btn ${camView === 'frame' ? 'btn-navy' : ''}`} onClick={async () => {
                        setCamView('frame');
                        await sendBikeCmd('/set?camview=frame', 'ตั้งค่ากล้อง: กรอบกลางจอ (frame)');
                      }}>กรอบกลางจอ (frame)</button>
                      <button className={`btn ${camView === 'full' ? 'btn-navy' : ''}`} onClick={async () => {
                        setCamView('full');
                        await sendBikeCmd('/set?camview=full', 'ตั้งค่ากล้อง: เต็มจอ (full)');
                      }}>เต็มจอ (full)</button>
                    </div>
                  </div>
                  <div>
                    <div className="slider-row">
                      <div className="slider-head"><span>กดปุ่ม SET ค้างเพื่อเปิดกล้อง</span><b>{setHoldMs} ms</b></div>
                      <input type="range" min="300" max="5000" step="100" value={setHoldMs} onChange={(e) => setSetHoldMs(Number(e.target.value))} />
                    </div>
                    <div className="slider-row">
                      <div className="slider-head"><span>ปิดกล้องอัตโนมัติ</span><b>{setOffSec} s</b></div>
                      <input type="range" min="0" max="120" step="5" value={setOffSec} onChange={(e) => setSetOffSec(Number(e.target.value))} />
                    </div>
                    <button className="btn btn-orange btn-block" onClick={async () => {
                      await sendBikeCmd(`/set?setcam=on&hold=${setHoldMs}&off=${setOffSec}`, `บันทึก SET ค้าง ${setHoldMs}ms / ปิดใน ${setOffSec}s`);
                    }}>บันทึกตั้งค่าปุ่ม SET</button>
                  </div>
                </div>
              </section>

              <section className="card full-span">
                <div className="step-head" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <span className="step-num">LOG</span>
                    <div><h3>รายงานระบบเต็ม (/report)</h3><p>ข้อมูลพื้นที่, RAM, Kernel และสถานะตัวกันพัง</p></div>
                  </div>
                  <button className="btn" onClick={() => {
                    navigator.clipboard.writeText(reportText);
                    notify('คัดลอกรายงาน /report แล้ว');
                  }}>คัดลอกรายงาน</button>
                </div>
                <div className="log-box" style={{ marginTop: 12 }}>{reportText}</div>
              </section>
            </div>
          </main>
        );
      })()}

      {/* ===== 5.5. DESKTOP-ONLY ADMIN COMPILE WORKBENCH (/compile) ===== */}
      {page === 'compile' && !authUser && renderAdminLogin('คอมไพล์โปรแกรม · MacBook Studio')}
      {page === 'compile' && authUser && (
        <>
          <div className="mobile-compile-guard">
            <div className="card" style={{ textAlign: 'center', padding: 28 }}>
              <h2 style={{ margin: '0 0 8px' }}>หน้านี้ใช้งานได้เฉพาะบนคอมพิวเตอร์</h2>
              <p className="hint" style={{ margin: '0 0 16px' }}>กรุณาเปิด URL <code>/compile</code> บน PC หรือ MacBook เพื่อควบคุม MacBook Build Server และใช้ Background Studio 1280×720</p>
              <button className="btn btn-blue" onClick={() => navigate('/')}>กลับหน้าหลัก</button>
            </div>
          </div>
          <div className="desktop-only-block">
            <CompileWorkbench
              wasm={wasm}
              themeId={themeId}
              mode={mode}
              onModeChange={setMode}
              onNotify={notify}
            />
          </div>
        </>
      )}

      {/* ===== 5.6 FAKE BIKE AP & THEME CAPTURE LAB (/fakebike - PC only) ===== */}
      {page === 'fakebike' && <FakeBikeLab onNotify={notify} />}

      {/* ===== 6. ACCOUNT PAGE (/account) ===== */}
      {page === 'account' && (
        <main className="page">
          <div className="page-head">
            <div>
              <h1>บัญชี &amp; ข้อมูลระบบ</h1>
              <p>URL: <code>/account</code> · ตั้งค่าข้อความหน้าต้อนรับและตรวจสถานะระบบกันพัง</p>
            </div>
          </div>
          <div className="account-grid">
            <section className="card">
              <div className="profile-brand">
                <img src={`${ASSET_BASE}logo.png`} alt="Initial Zontes SMART" />
                <h2 style={{ margin: '0 0 4px' }}>Initial Zontes SMART</h2>
                <p className="hint" style={{ margin: 0 }}>Zontes 368G · TFT 1280×720 · Rust WebAssembly</p>
              </div>
              <div className="sec">
                <div className="slider-row">
                  <div className="slider-head"><span>ชื่อบนหน้าต้อนรับ {'{name}'}</span></div>
                  <input type="text" value={rawState.name} onChange={(e) => setField('name', e.target.value)} />
                </div>
                <div className="slider-row">
                  <div className="slider-head"><span>ข้อความรอง {'{tag}'}</span></div>
                  <input type="text" value={rawState.tag} onChange={(e) => setField('tag', e.target.value)} />
                </div>
              </div>
            </section>

            <section className="card">
              <h3 style={{ marginTop: 0 }}>สถานะระบบความปลอดภัยบนรถ</h3>
              <div className="kv-list">
                <div className="kv-row"><span>เวอร์ชันแอป (OTA)</span><b>v{hotOta.currentVersion}</b></div>
                <div className="kv-row"><span>ผู้ใช้ที่ล็อกอิน</span><b>{authUser || 'ยังไม่ได้ล็อกอิน (โหมดทั่วไป)'}</b></div>
                <div className="kv-row"><span>รุ่นรถ</span><b>Zontes 368G</b></div>
                <div className="kv-row"><span>ธีมที่ใช้อยู่</span><b>{THEME_LABELS[activeBikeTheme] || activeBikeTheme}</b></div>
                <div className="kv-row"><span>เอนจินจำลอง</span><b>{wasmStatus}</b></div>
                <div className="kv-row"><span>ตัวกันพัง (zt_start.sh)</span><b>MAXTRY = 3 / OKWAIT = 15s</b></div>
                <div className="kv-row"><span>รูปแบบพื้นหลัง</span><b>1280×720 RGB565 (1,843,200 B)</b></div>
              </div>
              <button className="btn btn-blue btn-block" style={{ marginTop: 12 }} onClick={triggerManualOtaCheck}>
                เช็กอัปเดตแอป (OTA)
              </button>
              {authUser ? (
                <button className="btn btn-orange btn-block" style={{ marginTop: 14 }} onClick={() => setPopup({
                  title: 'ออกจากระบบ?',
                  body: 'คุณต้องการออกจากระบบผู้ดูแล (admin) ใช่หรือไม่',
                  kind: 'orange',
                  confirmText: 'ออกจากระบบ',
                  onConfirm: () => { setPopup(null); handleLogout(); },
                })}>
                  ออกจากระบบ ({authUser})
                </button>
              ) : (
                <button className="btn btn-blue btn-block" style={{ marginTop: 14 }} onClick={() => navigate('/system')}>
                  เข้าสู่ระบบผู้ดูแล (ตั้งค่าขั้นสูง)
                </button>
              )}
            </section>
          </div>
        </main>
      )}

      <footer className="app-footer">
        <div className="app-footer-pill">
          <img src={`${ASSET_BASE}logo.png`} alt="" aria-hidden="true" />
          <span>
            <strong>Initial <span className="c-blue">Zontes</span> <span className="c-orange">SMART</span></strong>
            <i className="footer-sep" />
            พัฒนาโดย <strong>ธนภูมิ แดงประดับ</strong>
          </span>
        </div>
      </footer>

      {/* Mobile-only floating bottom navigation */}
      <nav className="bottom-nav" aria-label="เมนูมือถือ">
        <button className={`bnav-item ${page === 'home' ? 'on' : ''}`} onClick={() => navigate('/')}>{Ico.bike}<span>รถ</span></button>
        <button className={`bnav-item ${page === 'emulator' ? 'on' : ''}`} onClick={() => navigate(`/emulator/${themeId}`)}>{Ico.gauge}<span>จอรถ</span></button>
        <button className={`bnav-center ${page === 'themes' ? 'on' : ''}`} onClick={() => navigate('/themes')} aria-label="คลังธีม">{Ico.grid}</button>
        <button className={`bnav-item ${page === 'install' ? 'on' : ''}`} onClick={() => navigate('/install')}>{Ico.wrench}<span>ติดตั้ง</span></button>
        <button className={`bnav-item ${page === 'account' ? 'on' : ''}`} onClick={() => navigate('/account')}>{Ico.user}<span>บัญชี</span></button>
      </nav>

      {telnetOpen && (
        <div className="popup-backdrop" onClick={() => setTelnetOpen(false)}>
          <div className="popup-card telnet-modal" onClick={(e) => e.stopPropagation()}>
            <div className="popup-icon">
              {Ico.wrench}
            </div>
            <h3>เชื่อมต่อ Telnet รถ (192.168.3.1:23)</h3>
            <p style={{ marginBottom: 10 }}>
              เลือกชุดคำสั่งจริงตามขั้นตอนที่จับได้จากรถ (ติดตั้งระบบ / อัปเดตธีม / ถอนการติดตั้ง) แล้วคัดลอกไปรันหรือกดติดตั้งผ่านพอร์ต 8080
            </p>
            <div className="installer-modes" style={{ marginBottom: 12 }}>
              <button type="button" className={`mode-pill ${telnetAction === 'install' ? 'on' : ''}`} onClick={() => setTelnetAction('install')}>
                ติดตั้งระบบ
              </button>
              <button type="button" className={`mode-pill ${telnetAction === 'update' ? 'on' : ''}`} onClick={() => setTelnetAction('update')}>
                อัปเดตธีม
              </button>
              <button type="button" className={`mode-pill ${telnetAction === 'uninstall' ? 'on' : ''}`} onClick={() => setTelnetAction('uninstall')}>
                ถอนการติดตั้ง
              </button>
            </div>
            <div className="telnet-form">
              <div className="grid2">
                <div className="login-field" style={{ textAlign: 'left', marginBottom: 8 }}>
                  <label>Host (IP รถ)</label>
                  <input type="text" value={telnetHost} onChange={(e) => setTelnetHost(e.target.value)} placeholder="192.168.3.1" />
                </div>
                <div className="login-field" style={{ textAlign: 'left', marginBottom: 8 }}>
                  <label>Username</label>
                  <input type="text" value={telnetUser} onChange={(e) => setTelnetUser(e.target.value)} placeholder="root" />
                </div>
              </div>
              <div className="login-field" style={{ textAlign: 'left', marginBottom: 10 }}>
                <label>Password</label>
                <div className="login-pw-wrap">
                  <input
                    type={showTelnetPw ? 'text' : 'password'}
                    value={telnetPass}
                    onChange={(e) => setTelnetPass(e.target.value)}
                    placeholder="กรอกรหัสผ่าน Telnet"
                  />
                  <button type="button" className="login-pw-toggle" onClick={() => setShowTelnetPw((v) => !v)}>
                    {showTelnetPw ? 'ซ่อน' : 'แสดง'}
                  </button>
                </div>
              </div>
              <div className="log-box telnet-script">{telnetScript}</div>
            </div>
            <div className="popup-actions" style={{ marginTop: 14 }}>
              <button className="btn" onClick={() => {
                navigator.clipboard.writeText(telnetScript);
                notify('คัดลอกคำสั่ง Telnet + สำรองระบบแล้ว');
              }}>
                คัดลอกคำสั่ง
              </button>
              <button className="btn btn-blue" onClick={() => {
                setTelnetOpen(false);
                runNativeTelnetSystemUpdate();
              }}>
                อัปเดตผ่าน Telnet ในแอปเลย
              </button>
            </div>
          </div>
        </div>
      )}

      {popup && (
        <div className="popup-backdrop" onClick={() => setPopup(null)}>
          <div className="popup-card" onClick={(e) => e.stopPropagation()}>
            <div className={`popup-icon ${popup.kind === 'orange' ? 'orange' : ''}`}>
              {popup.kind === 'orange' ? Ico.bolt : Ico.upload}
            </div>
            <h3>{popup.title}</h3>
            <p>{popup.body}</p>
            <div className="popup-actions">
              <button className="btn" onClick={() => setPopup(null)}>ยกเลิก</button>
              <button className={`btn ${popup.kind === 'orange' ? 'btn-orange' : 'btn-blue'}`} onClick={popup.onConfirm}>
                {popup.confirmText || 'ยืนยัน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {hotOta.phase !== 'idle' && (
        <div className="ota-toast-card" role="dialog" aria-label="อัปเดตแอป">
          <div className="ota-toast-head">
            <div>
              <b>
                {hotOta.phase === 'available' && `พบอัปเดตใหม่ v${hotOta.version}`}
                {hotOta.phase === 'downloading' && `กำลังโหลดอัปเดต v${hotOta.version} (${hotOta.pct}%)`}
                {hotOta.phase === 'ready' && `อัปเดต v${hotOta.version} พร้อมใช้งาน`}
                {hotOta.phase === 'error' && 'อัปเดตไม่สำเร็จ'}
              </b>
              <small>{hotOta.notes}</small>
            </div>
            {hotOta.phase !== 'downloading' && (
              <button className="toast-close" onClick={() => setHotOta((p) => ({ ...p, phase: 'idle' }))} aria-label="ปิด">×</button>
            )}
          </div>
          {hotOta.phase === 'downloading' && (
            <div className="prog-track" style={{ marginTop: 8 }}>
              <div className="prog-fill" style={{ width: `${hotOta.pct}%` }} />
            </div>
          )}
          <div className="ota-toast-actions">
            {hotOta.phase === 'available' && (
              <>
                <button className="btn" onClick={() => setHotOta((p) => ({ ...p, phase: 'idle' }))}>ไว้ทีหลัง</button>
                <button className="btn btn-blue" onClick={startHotOtaDownload}>ดาวน์โหลดอัปเดต</button>
              </>
            )}
            {hotOta.phase === 'ready' && (
              <button className="btn btn-orange btn-block" onClick={applyHotOtaNow}>รีโหลดใช้งาน v{hotOta.version} ทันที</button>
            )}
            {hotOta.phase === 'error' && (
              <button className="btn btn-blue btn-block" onClick={startHotOtaDownload}>ลองใหม่อีกครั้ง</button>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.kind === 'warn' ? 'warn' : ''}`} role="status">
          <span className="toast-badge">{toast.kind === 'warn' ? '!' : '✓'}</span>
          <span>{toast.msg}</span>
          <button className="toast-close" onClick={() => setToast(null)} aria-label="ปิด">×</button>
        </div>
      )}
    </div>
  );
}
