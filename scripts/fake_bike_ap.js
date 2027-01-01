#!/usr/bin/env node
/**
 * Local Fake Zontes 368G Bike AP & Theme Capture Helper (Zero external dependencies, ESM).
 *
 * What it starts:
 *   1) Fake Bike HTTP Server on 0.0.0.0:8080 (emulates Zontes /state, /live, /set, /sys, /update, /mine, /bg, ...)
 *      - Captures every incoming HTTP request + saves all uploaded bodies & multipart files to ./captured_themes/
 *   2) Optional Fake Telnet Capture Server on 0.0.0.0:23 (toggle via Control API or --telnet)
 *   3) Local Control API on 127.0.0.1:8090 (CORS enabled so the PC Web UI /fakebike can control it live)
 *      - Can start/stop Windows 10/11 Mobile Hotspot with custom SSID (e.g. ZT_5258656bn) & password
 *      - Can optionally add secondary IP 192.168.3.1/24 to the Hotspot adapter (requires Run as Admin)
 *
 * Usage:
 *   node scripts/fake_bike_ap.js
 *   node scripts/fake_bike_ap.js --port 8080 --control-port 8090 --telnet
 *   node scripts/fake_bike_ap.js --ssid ZT_5258656bn --pass 12345678 --hotspot
 */

import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Parse CLI args
const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const i = args.indexOf(flag);
  if (i >= 0 && i + 1 < args.length) return args[i + 1];
  return fallback;
}
function hasFlag(flag) {
  return args.includes(flag);
}

const HTTP_PORT = Number(getArg('--port', 8080));
const CONTROL_PORT = Number(getArg('--control-port', 8090));
const TELNET_PORT = Number(getArg('--telnet-port', 23));
const DEFAULT_CAPTURE_DIR = path.resolve(
  getArg('--out', path.join(__dirname, '..', '..', 'captured_themes'))
);

fs.mkdirSync(DEFAULT_CAPTURE_DIR, { recursive: true });

// Live fake bike state returned on GET /state
const bikeState = {
  id: 'ZT-5258656BN',
  theme: 'bighex',
  lic: 'unlocked',
  pkg: 'ALL',
  hzswap: 'off',
  enable: '1',
  factory: '0',
  hb: 'alive',
  drawage: '1',
  free: '142800',
  stop_s: '15',
  sum_s: '20',
  country: 'th',
  rc: '1',
  camview: 'frame',
  wvideo: '0',
  ver: 'full',
};

const MAX_LOGS = 250;
let nextLogId = 1;
const requestLogs = [];
const hotspotState = {
  active: false,
  ssid: getArg('--ssid', 'ZT_5258656bn'),
  password: getArg('--pass', '12345678'),
  bound19216831: false,
  hotspotIp: '',
  lastMessage: 'ยังไม่เปิด Hotspot (HTTP Server พร้อมรับที่พอร์ต ' + HTTP_PORT + ')',
  busy: false,
};

let isAdmin = false;
let telnetServer = null;
let telnetRunning = false;
let telnetError = '';

// Dynamic inetd capture state (e.g. port 9500 upload + port 9501 md5sum verify)
const inetdState = {
  targetFile: 'upload.bin',
  lastUploadedMd5: '',
  lastUploadedSize: 0,
  servers: [],
};
const virtualTmpFiles = new Map();
let virtualZtFiles = null;
let virtualZtVer = null;

function parseTarEntries(buf) {
  const entries = [];
  if (!Buffer.isBuffer(buf)) return entries;
  let off = 0;
  while (off + 512 <= buf.length) {
    const hdr = buf.subarray(off, off + 512);
    if (hdr.every((b) => b === 0)) break;
    const rawName = hdr.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = hdr.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const fullName = (prefix ? `${prefix}/${rawName}` : rawName).replace(/^\.\//, '').replace(/^\/+/, '');
    const sizeStr = hdr.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim();
    const size = parseInt(sizeStr || '0', 8) || 0;
    const typeFlag = String.fromCharCode(hdr[156]);
    off += 512;
    if ((typeFlag === '0' || typeFlag === '\0') && fullName) {
      const data = buf.subarray(off, Math.min(off + size, buf.length));
      entries.push({ name: fullName, data });
    }
    off += Math.ceil(size / 512) * 512;
  }
  return entries;
}

function stopInetdServers() {
  for (const s of inetdState.servers) {
    try { s.close(); } catch {}
  }
  inetdState.servers = [];
}

function startInetdCaptureServers(ztxConfLines, ztinScript) {
  stopInetdServers();
  // Parse target file from ztinScript (e.g. `cat > /etc/zt/zt_a2.so.new.tmp` or `/tmp/zt_pics.tar`)
  const mTarget = />\s*([^\s;'"]+)/.exec(ztinScript || '');
  if (mTarget) inetdState.targetFile = mTarget[1];

  // Parse ports from ztx.conf lines (e.g. `9500 stream tcp ...` and `9501 stream tcp ... md5sum ...`)
  const ports = new Map();
  for (const ln of ztxConfLines) {
    const m = /^(\d+)\s+stream\s+tcp\b(.*)$/i.exec(ln.trim());
    if (m) ports.set(Number(m[1]), m[2].trim());
  }
  if (!ports.has(9500)) ports.set(9500, 'cat');
  if (!ports.has(9501)) ports.set(9501, `md5sum ${inetdState.targetFile}`);

  for (const [port, spec] of ports.entries()) {
    const isMd5Port = /md5sum/i.test(spec) || port === 9501;
    const srv = net.createServer((sock) => {
      const clientIp = String(sock.remoteAddress || '').replace(/^::ffff:/, '');
      if (isMd5Port) {
        const md5TargetMatch = /md5sum\s+([^\s;'"]+)/i.exec(spec);
        const targetPath = md5TargetMatch ? md5TargetMatch[1] : inetdState.targetFile;
        const reply = inetdState.lastUploadedMd5
          ? `${inetdState.lastUploadedMd5}  ${targetPath}\n`
          : `d41d8cd98f00b204e9800998ecf8427e  ${targetPath}\n`;
        sock.end(reply);
        console.log(`[INETD:${port}] ${clientIp} md5 -> ${reply.trim()}`);
        pushLog({
          source: 'inetd',
          method: 'TCP',
          clientIp,
          url: `:${port} md5sum -> ${inetdState.lastUploadedMd5.slice(0, 12)}…`,
          path: `/inetd/${port}`,
          query: {},
          headers: {},
          bodyLen: reply.length,
          bodyPreview: reply.trim(),
          savedFiles: [],
        });
        return;
      }

      // Data upload port (e.g. 9500)
      const chunks = [];
      sock.on('data', (d) => chunks.push(d));
      sock.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (buf.length > 0) {
          inetdState.lastUploadedMd5 = crypto.createHash('md5').update(buf).digest('hex');
          inetdState.lastUploadedSize = buf.length;
          if (inetdState.targetFile) virtualTmpFiles.set(inetdState.targetFile, buf);
          const baseName = path.basename(inetdState.targetFile || `inetd_${port}.bin`);
          const info = saveCapturedPayload(buf, {
            clientIp,
            method: 'TCP9500',
            url: `tcp://192.168.3.1:${port} -> ${inetdState.targetFile}`,
            path: inetdState.targetFile,
            query: {},
            contentType: 'application/octet-stream',
            headers: {},
          }, baseName);
          console.log(`[INETD:${port}] ${clientIp} uploaded ${buf.length} B -> ${info.fileName} (md5=${inetdState.lastUploadedMd5})`);
          pushLog({
            source: 'inetd',
            method: 'TCP',
            clientIp,
            url: `:${port} -> ${inetdState.targetFile}`,
            path: `/inetd/${port}`,
            query: {},
            headers: {},
            bodyLen: buf.length,
            bodyPreview: `[${info.format}] ${buf.length.toLocaleString()} bytes · md5=${inetdState.lastUploadedMd5}`,
            savedFiles: [info.fileName],
          });
        }
      });
      sock.on('error', () => {});
    });
    srv.on('error', (err) => console.error(`[INETD:${port}] ERR:`, err.message));
    srv.listen(port, '0.0.0.0', () => {
      console.log(`  [INETD:${port}] listening (${isMd5Port ? 'md5sum' : 'upload -> ' + inetdState.targetFile})`);
    });
    inetdState.servers.push(srv);
  }
}

function checkIsAdmin() {
  if (process.platform !== 'win32') {
    isAdmin = typeof process.getuid === 'function' && process.getuid() === 0;
    return Promise.resolve(isAdmin);
  }
  return new Promise((resolve) => {
    execFile('net', ['session'], { windowsHide: true }, (err) => {
      isAdmin = !err;
      resolve(isAdmin);
    });
  });
}

function getLocalInterfaces() {
  const nets = os.networkInterfaces();
  const out = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push({
          name,
          address: info.address,
          netmask: info.netmask,
          mac: info.mac,
          isHotspotLikely: /local area connection\*|wi-fi direct|hotspot/i.test(name) || info.address === '192.168.137.1',
          isBikeSubnet: info.address.startsWith('192.168.3.'),
        });
      }
    }
  }
  return out;
}

function safeName(s) {
  return String(s || 'req')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'req';
}

function detectFormat(buf, contentType = '', fallbackName = '') {
  const lowerCt = String(contentType || '').toLowerCase();
  const lowerName = String(fallbackName || '').toLowerCase();
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) return { ext: '.tar.gz', tag: 'GZIP' };
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return { ext: '.zip', tag: 'ZIP' };
  if (buf.length >= 262 && buf.subarray(257, 262).toString('ascii') === 'ustar') return { ext: '.tar', tag: 'TAR' };
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: '.png', tag: 'PNG' };
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: '.jpg', tag: 'JPG' };
  if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'GIF8') return { ext: '.gif', tag: 'GIF' };
  if (buf.length === 1843200) return { ext: '.raw', tag: 'RGB565' };
  if (lowerCt.includes('json')) return { ext: '.json', tag: 'JSON' };
  if (lowerName.endsWith('.ztu')) return { ext: '.ztu', tag: 'ZTU' };
  if (lowerName.endsWith('.tar.gz') || lowerName.endsWith('.tgz')) return { ext: '.tar.gz', tag: 'GZIP' };
  if (lowerName.endsWith('.tar')) return { ext: '.tar', tag: 'TAR' };
  if (lowerName.endsWith('.zip')) return { ext: '.zip', tag: 'ZIP' };
  if (lowerName.endsWith('.raw')) return { ext: '.raw', tag: 'RAW' };
  // Check printable text
  const sample = buf.subarray(0, Math.min(buf.length, 512));
  let nonText = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b === 0 || (b < 9 || (b > 13 && b < 32))) nonText++;
  }
  if (sample.length > 0 && nonText / sample.length < 0.05) {
    const txt = sample.toString('utf8').trim();
    if (txt.startsWith('{') || txt.startsWith('[')) return { ext: '.json', tag: 'JSON' };
    return { ext: '.txt', tag: 'TEXT' };
  }
  return { ext: '.bin', tag: 'BIN' };
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function pushLog(entry) {
  const rec = {
    id: nextLogId++,
    ts: new Date().toISOString(),
    ...entry,
  };
  requestLogs.unshift(rec);
  if (requestLogs.length > MAX_LOGS) requestLogs.length = MAX_LOGS;
  const sz = entry.bodyLen ? ` (${entry.bodyLen.toLocaleString()} B)` : '';
  const files = entry.savedFiles?.length ? ` -> saved: ${entry.savedFiles.join(', ')}` : '';
  console.log(`[${rec.method}] ${rec.clientIp} ${rec.url}${sz}${files}`);
  return rec;
}

function saveCapturedPayload(buf, meta, explicitName = '') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fmt = detectFormat(buf, meta.contentType, explicitName);
  const basePart = explicitName
    ? safeName(path.basename(explicitName, path.extname(explicitName)))
    : safeName(meta.path || 'payload');
  const fileName = `${stamp}_${meta.method}_${basePart}${fmt.ext}`;
  const fullPath = path.join(DEFAULT_CAPTURE_DIR, fileName);
  fs.writeFileSync(fullPath, buf);
  const hash = sha256(buf);
  const metaObj = {
    fileName,
    format: fmt.tag,
    size: buf.length,
    sha256: hash,
    ts: new Date().toISOString(),
    clientIp: meta.clientIp,
    method: meta.method,
    url: meta.url,
    path: meta.path,
    query: meta.query,
    contentType: meta.contentType || '',
    headers: meta.headers || {},
    originalName: explicitName || '',
  };
  fs.writeFileSync(`${fullPath}.meta.json`, JSON.stringify(metaObj, null, 2), 'utf8');
  return metaObj;
}

function extractMultipartFiles(bodyBuf, contentType, meta) {
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  if (!m) return [];
  const boundary = `--${m[1] || m[2]}`;
  const boundaryBuf = Buffer.from(boundary);
  const saved = [];
  let start = bodyBuf.indexOf(boundaryBuf);
  while (start !== -1) {
    let partStart = start + boundaryBuf.length;
    if (bodyBuf[partStart] === 0x2d && bodyBuf[partStart + 1] === 0x2d) break; // closing --
    if (bodyBuf[partStart] === 0x0d && bodyBuf[partStart + 1] === 0x0a) partStart += 2;
    else if (bodyBuf[partStart] === 0x0a) partStart += 1;

    const next = bodyBuf.indexOf(boundaryBuf, partStart);
    if (next === -1) break;
    let partEnd = next;
    if (bodyBuf[partEnd - 2] === 0x0d && bodyBuf[partEnd - 1] === 0x0a) partEnd -= 2;
    else if (bodyBuf[partEnd - 1] === 0x0a) partEnd -= 1;

    const part = bodyBuf.subarray(partStart, partEnd);
    let headerEnd = part.indexOf('\r\n\r\n');
    let sepLen = 4;
    if (headerEnd === -1) {
      headerEnd = part.indexOf('\n\n');
      sepLen = 2;
    }
    if (headerEnd !== -1) {
      const hdrTxt = part.subarray(0, headerEnd).toString('utf8');
      const data = part.subarray(headerEnd + sepLen);
      const fnMatch = /filename="([^"]+)"/i.exec(hdrTxt);
      const ctMatch = /content-type:\s*([^\r\n]+)/i.exec(hdrTxt);
      if (fnMatch && data.length > 0) {
        const info = saveCapturedPayload(
          data,
          { ...meta, contentType: ctMatch ? ctMatch[1].trim() : meta.contentType },
          fnMatch[1]
        );
        saved.push(info.fileName);
      }
    }
    start = next;
  }
  return saved;
}

function sendHttp(res, code, data, ctype = 'text/plain; charset=utf-8', extraHeaders = {}) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  res.writeHead(code, {
    'Content-Type': ctype,
    'Content-Length': buf.length,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(buf);
}

// =========================================================
// 1. FAKE ZONTES 368G BIKE HTTP SERVER (Port 8080 + Port 80 mirror)
// =========================================================
function handleBikeHttp(req, res) {
  const host = req.headers.host || `127.0.0.1:${HTTP_PORT}`;
  const url = new URL(req.url || '/', `http://${host}`);
  const p = decodeURIComponent(url.pathname);
  const clientIp = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const query = {};
  for (const [k, v] of url.searchParams.entries()) query[k] = v;

  if (req.method === 'OPTIONS') {
    return sendHttp(res, 204, '');
  }

  const chunks = [];
  let totalBytes = 0;
  const MAX_BODY = 150 * 1024 * 1024; // 150 MB capture limit

  req.on('data', (chunk) => {
    totalBytes += chunk.length;
    if (totalBytes <= MAX_BODY) chunks.push(chunk);
  });

  req.on('end', () => {
    const bodyBuf = Buffer.concat(chunks);
    const contentType = String(req.headers['content-type'] || '');
    const savedFiles = [];
    let bodyPreview = '';

    const meta = {
      clientIp,
      method: req.method,
      url: req.url,
      path: p,
      query,
      contentType,
      headers: req.headers,
    };

    if (bodyBuf.length > 0) {
      if (contentType.toLowerCase().includes('multipart/form-data')) {
        const extracted = extractMultipartFiles(bodyBuf, contentType, meta);
        savedFiles.push(...extracted);
      }
      // Save raw request body too if nothing was extracted or if binary/theme upload
      if (savedFiles.length === 0) {
        const saved = saveCapturedPayload(bodyBuf, meta);
        savedFiles.push(saved.fileName);
      }
      const fmt = detectFormat(bodyBuf, contentType);
      if (fmt.tag === 'TEXT' || fmt.tag === 'JSON') {
        bodyPreview = bodyBuf.subarray(0, 600).toString('utf8');
      } else {
        bodyPreview = `[${fmt.tag}] ${bodyBuf.length.toLocaleString()} bytes · sha256=${sha256(bodyBuf).slice(0, 16)}…`;
      }
    }

    // Record live log (skip noisy favicon requests)
    if (p !== '/favicon.ico') {
      pushLog({
        source: 'http',
        method: req.method,
        clientIp,
        url: req.url,
        path: p,
        query,
        headers: req.headers,
        bodyLen: bodyBuf.length,
        bodyPreview,
        savedFiles,
      });
    }

    // Update mock state when installer hits /set or /sys
    if (p === '/set' && req.method !== 'GET') {
      if (Object.keys(query).length) Object.assign(bikeState, query);
      if (bodyBuf.length > 0 && bodyBuf.length < 4096) {
        const txt = bodyBuf.toString('utf8');
        for (const ln of txt.split(/\r?\n/)) {
          const i = ln.indexOf('=');
          if (i > 0) bikeState[ln.slice(0, i).trim()] = ln.slice(i + 1).trim();
        }
      }
      return sendHttp(res, 200, 'OK\n');
    }

    if (p === '/sys') {
      if (query.do === 'camon') bikeState.rc = '1';
      else if (query.do === 'camoff') bikeState.rc = '0';
      else if (query.do === 'factory') bikeState.factory = '1';
      else if (query.do === 'theme' || query.do === 'addon') {
        bikeState.factory = '0';
        bikeState.enable = '1';
      } else if (query.do === 'disable') bikeState.enable = '0';
      else if (query.do === 'enable') bikeState.enable = '1';
      return sendHttp(res, 200, 'OK\n');
    }

    if (p === '/state') {
      const body = Object.entries(bikeState).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
      return sendHttp(res, 200, body);
    }

    if (p === '/live') {
      const body = 'spd=0\nrpm=0\ncool=32\nbatt=13.2\nrange=214\nodo=8456\nage=0\n';
      return sendHttp(res, 200, body);
    }

    if (p === '/report') {
      const body = [
        '== ZT REPORT (fake bike capture)',
        '== CAUSE',
        'add-on is running (heartbeat: alive)',
        '== STATE',
        `enable=${bikeState.enable} bootfail=0 theme=${bikeState.theme} factory=${bikeState.factory}`,
        `draw_age_s ${bikeState.drawage}`,
        '== STORAGE (/etc/zt)',
        `/dev/mmcblk0p5  262144  119344  ${bikeState.free}  46%  /etc/zt`,
        '== LICENCE',
        `id=${bikeState.id} pkg=${bikeState.pkg} lic=${bikeState.lic}`,
        '== END',
      ].join('\n') + '\n';
      return sendHttp(res, 200, body);
    }

    if (p === '/log') {
      return sendHttp(res, 200, '[fake-bike] capture helper active\n');
    }

    if (p === '/fuel' || p === '/clips') {
      return sendHttp(res, 200, '');
    }

    if (p === '/' || p === '/index.html') {
      const html = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zontes 368G Fake Bike</title><style>body{font-family:system-ui,sans-serif;background:#f4f7fb;color:#0b2545;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.card{background:#fff;border:1px solid #d9e2ec;border-radius:18px;padding:24px;max-width:420px;box-shadow:0 8px 28px rgba(11,37,69,.08)}h1{margin:0 0 8px;font-size:20px}code{background:#ebf1f8;padding:2px 6px;border-radius:6px}</style></head><body><div class="card"><h1>Zontes 368G Fake Bike พร้อมดักข้อมูล</h1><p>ID: <code>${bikeState.id}</code> · Theme: <code>${bikeState.theme}</code></p><p>ทุกคำขอและไฟล์ที่แอปส่งเข้ามาที่พอร์ต <code>${HTTP_PORT}</code> จะถูกบันทึกลง <code>captured_themes/</code></p></div></body></html>`;
      return sendHttp(res, 200, html, 'text/html; charset=utf-8');
    }

    // Default: accept everything with 200 OK so unknown installer endpoints keep uploading!
    return sendHttp(res, 200, 'OK\n');
  });
}

const bikeServer = http.createServer(handleBikeHttp);
const bikeServer80 = http.createServer(handleBikeHttp);

// Minimal FTP Capture Server (Port 21) in case the installer uploads /tmp/zt*.tar via FTP
function startFtpServer() {
  let pasvPort = 50000;
  const ftpSrv = net.createServer((sock) => {
    const clientIp = String(sock.remoteAddress || '').replace(/^::ffff:/, '');
    let buf = '';
    let dataServer = null;
    let pasvSocket = null;
    let pendingUpload = null;
    let cwd = '/tmp';

    const writeFtp = (line) => sock.write(`${line}\r\n`);
    writeFtp('220 ZT-368G FTP Server Ready');
    pushLog({
      source: 'ftp',
      method: 'FTP',
      clientIp,
      url: 'ftp://:21 (connected)',
      path: '/ftp',
      query: {},
      headers: {},
      bodyLen: 0,
      bodyPreview: 'Client connected to fake FTP port 21',
      savedFiles: [],
    });

    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r\n|\n|\r/);
      buf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        const sp = line.indexOf(' ');
        const cmd = (sp === -1 ? line : line.slice(0, sp)).toUpperCase();
        const arg = sp === -1 ? '' : line.slice(sp + 1).trim();
        pushLog({
          source: 'ftp',
          method: 'FTP',
          clientIp,
          url: `${cmd} ${arg}`.trim(),
          path: '/ftp/cmd',
          query: {},
          headers: {},
          bodyLen: line.length,
          bodyPreview: line,
          savedFiles: [],
        });

        if (cmd === 'USER') writeFtp('331 Password required');
        else if (cmd === 'PASS') writeFtp('230 Logged in');
        else if (cmd === 'SYST') writeFtp('215 UNIX Type: L8');
        else if (cmd === 'TYPE') writeFtp(`200 Type set to ${arg || 'I'}`);
        else if (cmd === 'PWD') writeFtp(`257 "${cwd}" is current directory`);
        else if (cmd === 'CWD') { cwd = arg || cwd; writeFtp(`250 Directory changed to ${cwd}`); }
        else if (cmd === 'SIZE') writeFtp('550 File not found');
        else if (cmd === 'PASV') {
          if (dataServer) { try { dataServer.close(); } catch {} }
          const port = pasvPort++;
          if (pasvPort > 50020) pasvPort = 50000;
          dataServer = net.createServer((ds) => {
            pasvSocket = ds;
            const chunks = [];
            ds.on('data', (d) => chunks.push(d));
            ds.on('end', () => {
              const data = Buffer.concat(chunks);
              if (pendingUpload && data.length > 0) {
                const info = saveCapturedPayload(data, {
                  clientIp,
                  method: 'FTP',
                  url: `ftp://${clientIp}/${pendingUpload}`,
                  path: pendingUpload,
                  query: {},
                  contentType: 'application/octet-stream',
                  headers: {},
                }, path.basename(pendingUpload));
                pushLog({
                  source: 'ftp',
                  method: 'FTP',
                  clientIp,
                  url: `STOR ${pendingUpload}`,
                  path: '/ftp/stor',
                  query: {},
                  headers: {},
                  bodyLen: data.length,
                  bodyPreview: `[FTP UPLOAD] ${data.length.toLocaleString()} bytes`,
                  savedFiles: [info.fileName],
                });
              }
              pendingUpload = null;
              writeFtp('226 Transfer complete');
            });
          });
          dataServer.listen(port, '0.0.0.0', () => {
            const p1 = Math.floor(port / 256);
            const p2 = port % 256;
            writeFtp(`227 Entering Passive Mode (192,168,3,1,${p1},${p2})`);
          });
        } else if (cmd === 'STOR') {
          pendingUpload = arg || 'upload.bin';
          writeFtp('150 Opening data connection');
        } else if (cmd === 'QUIT') {
          writeFtp('221 Goodbye');
          sock.end();
        } else {
          writeFtp('200 OK');
        }
      }
    });
    sock.on('error', () => {});
  });
  ftpSrv.on('error', () => {});
  ftpSrv.listen(21, '0.0.0.0', () => {
    console.log('  FTP Capture    : 0.0.0.0:21');
  });
}

function initVirtualZtFiles() {
  if (virtualZtFiles !== null) return virtualZtFiles;
  virtualZtFiles = new Map();
  const ztDir = path.resolve(__dirname, '..', '..', 'zt_work');
  if (!fs.existsSync(ztDir)) return virtualZtFiles;
  const rootFiles = ['zt_a2.so', 'zt_theme.so', 'web.sh', 'web_start.sh', 'wifi.sh', 'zt_start.sh', 'camflip.sh', 'libsdk_camera_flipH.so'];
  for (const f of rootFiles) {
    const p = path.join(ztDir, f);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      virtualZtFiles.set(f, crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex'));
    }
  }
  const walk = (sub) => {
    const dir = path.join(ztDir, sub);
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = `${sub}/${ent.name}`;
      if (ent.isDirectory()) walk(rel);
      else if (ent.isFile()) {
        virtualZtFiles.set(rel, crypto.createHash('md5').update(fs.readFileSync(path.join(ztDir, rel))).digest('hex'));
      }
    }
  };
  walk('www');
  walk('th');
  walk('fonts');
  return virtualZtFiles;
}

function applyTarToVirtualZt(tarBuf, clearPrefixes = []) {
  const files = initVirtualZtFiles();
  if (clearPrefixes.length) {
    for (const k of [...files.keys()]) {
      if (clearPrefixes.some((p) => k.startsWith(p)) && !/^th\/mine[123]\//.test(k)) {
        files.delete(k);
      }
    }
  }
  let count = 0;
  for (const ent of parseTarEntries(tarBuf)) {
    const md5 = crypto.createHash('md5').update(ent.data).digest('hex');
    files.set(ent.name, md5);
    if (ent.name === 'www/zt_ver.txt') {
      const firstLine = ent.data.toString('utf8').split(/\r?\n/)[0]?.trim().split(/\s+/)[0];
      if (firstLine) virtualZtVer = firstLine;
    }
    count++;
  }
  return count;
}

function getZtMd5Manifest() {
  const files = initVirtualZtFiles();
  const lines = [];
  const rootFiles = ['zt_a2.so', 'zt_theme.so', 'web.sh', 'web_start.sh', 'wifi.sh', 'zt_start.sh', 'camflip.sh', 'libsdk_camera_flipH.so'];
  for (const f of rootFiles) {
    if (files.has(f)) lines.push(`${files.get(f)}  ${f}`);
  }
  for (const [rel, md5] of files.entries()) {
    if (rel.startsWith('www/') || rel.startsWith('th/') || rel.startsWith('fonts/')) {
      lines.push(`${md5}  ${rel}`);
    }
  }
  return lines.join('\r\n') + (lines.length ? '\r\n' : '');
}

// =========================================================
// 2. OPTIONAL FAKE TELNET CAPTURE SERVER (Port 23)
// =========================================================
function startTelnetServer() {
  return new Promise((resolve) => {
    if (telnetRunning && telnetServer) {
      return resolve({ ok: true, port: TELNET_PORT, message: `Telnet ดักคำสั่งทำงานอยู่แล้วที่พอร์ต ${TELNET_PORT}` });
    }
    telnetError = '';
    const srv = net.createServer((sock) => {
      const clientIp = String(sock.remoteAddress || '').replace(/^::ffff:/, '');
      const lines = [];
      let stage = 'login'; // 'login' | 'pass' | 'shell'
      let lineBuf = '';
      let savedFile = '';
      let ztinScript = '';
      let ztxConfLines = [];

      const flushSession = () => {
        if (lineBuf.trim()) {
          lines.push(`# ${lineBuf}`);
          lineBuf = '';
        }
        if (lines.length === 0) return;
        const buf = Buffer.from(lines.join('\n') + '\n', 'utf8');
        const info = saveCapturedPayload(buf, {
          clientIp,
          method: 'TELNET',
          url: `telnet://${clientIp}:${TELNET_PORT}`,
          path: 'telnet_session',
          query: {},
          contentType: 'text/plain',
          headers: {},
        }, `telnet_${clientIp.replace(/\./g, '-')}.txt`);
        savedFile = info.fileName;
      };

      sock.setNoDelay(true);
      // Real Zontes 368G BusyBox telnetd: sends "login: ", accepts "root" with empty password, drops straight to "# " (NO Password: prompt!)
      stage = 'login';
      sock.write('\r\nZT-368G login: ');
      pushLog({
        source: 'telnet',
        method: 'TELNET',
        clientIp,
        url: `tcp://:${TELNET_PORT} (connected - waiting login, no password)`,
        path: '/telnet',
        query: {},
        headers: {},
        bodyLen: 0,
        bodyPreview: 'Client connected to fake Telnet port 23 (login -> # no password)',
        savedFiles: [],
      });

      sock.on('data', (chunk) => {
        // Strip telnet IAC negotiation sequences (0xFF xx xx)
        let clean = '';
        for (let i = 0; i < chunk.length; i++) {
          if (chunk[i] === 0xff && i + 2 < chunk.length) { i += 2; continue; }
          if (chunk[i] === 0x00) continue;
          clean += String.fromCharCode(chunk[i]);
        }
        lineBuf += clean;
        const parts = lineBuf.split(/\r\n|\n|\r/);
        lineBuf = parts.pop() || '';
        for (const rawLine of parts) {
          const line = rawLine.trim();
          if (stage === 'login') {
            lines.push(`[LOGIN] ${line || 'root'}`);
            pushLog({
              source: 'telnet',
              method: 'TELNET',
              clientIp,
              url: `LOGIN (${line || 'root'})`,
              path: '/telnet/login',
              query: {},
              headers: {},
              bodyLen: line.length,
              bodyPreview: `auto-login user: ${line || 'root'} -> # (no password)`,
              savedFiles: [],
            });
            stage = 'shell';
            sock.write('\r\nBusyBox v1.31.1 () built-in shell (ash)\r\n# ');
            continue;
          }
          lines.push(`# ${rawLine}`);
          if (rawLine.length > 150) flushSession();
          pushLog({
            source: 'telnet',
            method: 'TELNET',
            clientIp,
            url: line.slice(0, 800) || '(enter)',
            path: '/telnet/cmd',
            query: {},
            headers: {},
            bodyLen: rawLine.length,
            bodyPreview: rawLine.slice(0, 600),
            savedFiles: [],
          });
          if (/^exit$/i.test(line)) { sock.write('bye\r\n'); sock.end(); continue; }

          // Extract ONLY the final `; echo ZT_D""ONE_...` (or last `; echo ...`) so `&& echo 1 || echo 0; echo ZT_DONE_...` is not misparsed
          let mainCmd = line;
          let echoMarker = '';
          const ztDoneMatch = /(?:;|&&)\s*(?:true\s*;\s*)?echo\s+(ZT_D["']{0,2}ONE_[0-9]+)\s*$/i.exec(line);
          if (ztDoneMatch) {
            mainCmd = line.slice(0, ztDoneMatch.index).trim();
            echoMarker = ztDoneMatch[1].replace(/""|''/g, '');
          } else {
            const echoMatch = /.*\s*(?:;|&&)\s*echo\s+([^\s;|&]+)\s*$/i.exec(line);
            if (echoMatch) {
              const idx = line.lastIndexOf('echo ');
              mainCmd = line.slice(0, idx).replace(/[;&\s]+$/, '').trim();
              echoMarker = echoMatch[1].replace(/""|''/g, '').replace(/^["']|["']$/g, '');
            } else if (/^echo\s+(.+)$/i.test(line)) {
              mainCmd = '';
              echoMarker = line.replace(/^echo\s+/i, '').replace(/""|''/g, '').replace(/^["']|["']$/g, '');
            }
          }

          let out = '';
          if (/fb0\/modes/i.test(mainCmd)) out = 'U:1280x720p-0\r\n';
          else if (/zt_ver\.txt/i.test(mainCmd)) out = `${virtualZtVer || bikeState.ver || 'full'}\r\n`;
          else if (/grep.*zt_lic/i.test(mainCmd)) out = `${bikeState.lic || 'unlocked'}\r\n`;
          else if (/md5sum\s+\/usr\/bin\/Launcher/i.test(mainCmd)) out = 'e0a133c4326860b1c2a0e3a6e67972ee\r\n';
          else if (/ls\s+-l\s+\/usr\/bin\/Launcher/i.test(mainCmd)) out = '-rwxr-xr-x 1 root root 116957280 Jan  1  2026 /usr/bin/Launcher\r\n';
          else if (/JC_/.test(mainCmd) && /Launcher/i.test(mainCmd)) out = 'JC_368GV25\r\nJC_368GV25_V\r\nJC_5T3_V\r\nJC_703T25\r\nJC_703T25_V\r\n';
          else if (/_ZN13SerialManager4dataE/.test(mainCmd)) out = 'YES\r\n';
          else if (/cd\s+\/etc\/zt\b.*md5sum/i.test(mainCmd)) out = getZtMd5Manifest();
          else if (/echo\s+BUSY\s*\|\|\s*echo\s+FREE/i.test(mainCmd)) out = 'FREE\r\n';
          else if (/du\s+-sk\s+\/etc\/zt\/th/i.test(mainCmd)) out = '55296\t/etc/zt/th\r\n3360\t/etc/zt/fonts\r\n13128\t/etc/zt/www\r\n';
          else if (/&&\s*echo\s+1\s*\|\|\s*echo\s+0/i.test(mainCmd)) out = '0\r\n';
          else if (/&&\s*echo\s+YES\s*\|\|\s*echo\s+NO/i.test(mainCmd)) out = 'YES\r\n';
          else if (/df\s+-k\s+\/etc\/zt.*cut\s+-d/i.test(mainCmd)) out = `${bikeState.free || '142800'}\r\n`;
          else if (/>\s*\/tmp\/ztin\.sh\b/i.test(mainCmd)) {
            const m = /echo\s+'([^']+)'/i.exec(mainCmd) || /echo\s+"([^"]+)"/i.exec(mainCmd);
            if (m) ztinScript = m[1];
          } else if (/>\s*\/tmp\/ztx\.conf\b/i.test(mainCmd)) {
            const m = /echo\s+'([^']+)'/i.exec(mainCmd) || /echo\s+"([^"]+)"/i.exec(mainCmd);
            if (m) {
              if (/>>/.test(mainCmd)) ztxConfLines.push(m[1]);
              else ztxConfLines = [m[1]];
            }
          } else if (/\/usr\/sbin\/inetd\s+\/tmp\/ztx\.conf/i.test(mainCmd)) {
            startInetdCaptureServers(ztxConfLines, ztinScript);
          } else if (/killall\s+inetd/i.test(mainCmd)) {
            stopInetdServers();
          } else if (/^mv\s+([^\s;&]+)\s+([^\s;&]+).*echo\s+MV_OK/i.test(mainCmd)) {
            const mMv = /^mv\s+([^\s;&]+)\s+([^\s;&]+)/i.exec(mainCmd);
            if (mMv && virtualTmpFiles.has(mMv[1])) {
              virtualTmpFiles.set(mMv[2], virtualTmpFiles.get(mMv[1]));
              virtualTmpFiles.delete(mMv[1]);
            }
            out = 'MV_OK\r\n';
          } else if (/tar\s+xf\s+\/tmp\/zt_pu\.tar\s+-C\s+\/etc\/zt/i.test(mainCmd)) {
            if (virtualTmpFiles.has('/tmp/zt_pu.tar')) {
              const cnt = applyTarToVirtualZt(virtualTmpFiles.get('/tmp/zt_pu.tar'));
              console.log(`[VIRTUAL /etc/zt] applied zt_pu.tar (${cnt} files)`);
            }
            out = 'ZT_PU_2\r\n';
          } else if (/tar\s+xf\s+\/tmp\/zt_wu\.tar\s+-C\s+\/tmp\/zt_wn/i.test(mainCmd)) {
            if (virtualTmpFiles.has('/tmp/zt_wu.tar')) {
              const cnt = applyTarToVirtualZt(virtualTmpFiles.get('/tmp/zt_wu.tar'));
              console.log(`[VIRTUAL /etc/zt] applied zt_wu.tar (${cnt} files)`);
            }
            out = 'ZT_SYN_2\r\nZT_CP_2\r\n';
          } else if (/tar\s+xf\s+\/tmp\/zt_pics\.tar\b/i.test(mainCmd)) {
            if (virtualTmpFiles.has('/tmp/zt_pics.tar')) {
              const cnt = applyTarToVirtualZt(virtualTmpFiles.get('/tmp/zt_pics.tar'), ['th/', 'fonts/']);
              console.log(`[VIRTUAL /etc/zt] applied zt_pics.tar (${cnt} files)`);
            }
            out = 'ZT_PIC_2\r\nZT_MINE=0=\r\n';
          } else if (/mv\s+\/etc\/zt\/zt_a2\.so\.new\s+\/etc\/zt\/zt_a2\.so/i.test(mainCmd)) {
            const soBuf = virtualTmpFiles.get('/etc/zt/zt_a2.so.new');
            if (soBuf) {
              const md5 = crypto.createHash('md5').update(soBuf).digest('hex');
              const files = initVirtualZtFiles();
              files.set('zt_a2.so', md5);
              files.set('zt_theme.so', md5);
              console.log(`[VIRTUAL /etc/zt] updated zt_a2.so & zt_theme.so (md5=${md5})`);
            }
            if (/touch\s+\/etc\/zt\/enable/i.test(mainCmd)) bikeState.enable = '1';
            const tokens = [];
            for (const m of mainCmd.matchAll(/&&\s*echo\s+([^\s;|>]+)(?!\s*>)/gi)) {
              const tok = m[1]
                .replace(/\$\(\((\d+)\+(\d+)\)\)/g, (_, a, b) => String(Number(a) + Number(b)))
                .replace(/""|''/g, '')
                .replace(/^["']|["']$/g, '');
              if (tok) tokens.push(tok);
            }
            out = (tokens.length ? tokens.join('\r\n') : 'ZT_SU_2') + '\r\n';
          }
          else if (/^uname\b/i.test(mainCmd)) out = 'Linux ZT-368G 4.9.118 armv7l GNU/Linux\r\n';
          else if (/^pwd$/i.test(mainCmd)) out = '/root\r\n';
          else if (/^id$/i.test(mainCmd)) out = 'uid=0(root) gid=0(root)\r\n';
          else if (/\bdf\b/i.test(mainCmd)) out = 'Filesystem           1K-blocks      Used Available Use% Mounted on\r\n/dev/mmcblk0p5          262144    119344    142800  46% /etc/zt\r\n';
          else if (/\bfree\b/i.test(mainCmd)) out = 'Mem:        1024000      412000      612000        1024       48000\r\n';
          else if (/pidof\s+Launcher/i.test(mainCmd)) out = '1234\r\n';
          else if (/cat\s+\/etc\/zt\/theme/i.test(mainCmd)) out = `${bikeState.theme}\r\n`;
          else if (/cat\s+\/etc\/zt\/enable/i.test(mainCmd)) out = `${bikeState.enable}\r\n`;
          else if (/cat\s+\/etc\/zt\/bootfail/i.test(mainCmd)) out = '0\r\n';
          else if (/echo\s+ZT_KF=\$/i.test(mainCmd)) out = 'ZT_KF=820240b9657860f8\r\n';
          else if (/echo\s+ZT_KF_AT=\$/i.test(mainCmd)) out = 'ZT_KF_AT==\r\n';
          else if (/cat\s+\/tmp\/zt_kf\.txt/i.test(mainCmd)) out = 'ZT_KN=0\r\n';
          else if (/^ls\b.*\/etc\/zt/i.test(mainCmd)) out = 'fonts  th  www  theme  zt_start.sh  zt_theme.so  zt_ver.txt\r\n';
          else {
            // Match ALL `... && echo <TOKEN>` occurrences in mainCmd (excluding `echo ... > file` redirects)
            const tokens = [];
            for (const m of mainCmd.matchAll(/&&\s*echo\s+([^\s;|>]+)(?!\s*>)/gi)) {
              const tok = m[1]
                .replace(/\$\(\((\d+)\+(\d+)\)\)/g, (_, a, b) => String(Number(a) + Number(b)))
                .replace(/""|''/g, '')
                .replace(/^["']|["']$/g, '');
              if (tok) tokens.push(tok);
            }
            if (tokens.length) out = tokens.join('\r\n') + '\r\n';
          }

          if (echoMarker) out += `${echoMarker}\r\n`;
          console.log(`[TELNET OUT] ${clientIp} -> ${out.length > 160 ? `${out.length} B (...${JSON.stringify(out.slice(-40))})` : JSON.stringify(out)}`);
          sock.write(`${out}# `);
        }
      });

      sock.on('close', () => {
        flushSession();
        if (savedFile) {
          console.log(`[TELNET] session saved -> ${savedFile}`);
        }
      });
      sock.on('error', () => flushSession());
    });

    srv.on('error', (err) => {
      telnetRunning = false;
      telnetServer = null;
      telnetError = err.code === 'EACCES'
        ? `ต้องรันด้วยสิทธิ์ Administrator เพื่อเปิดพอร์ต ${TELNET_PORT}`
        : `เปิดพอร์ต ${TELNET_PORT} ไม่ได้ (${err.code || err.message})`;
      resolve({ ok: false, message: telnetError });
    });

    srv.listen(TELNET_PORT, '0.0.0.0', () => {
      telnetServer = srv;
      telnetRunning = true;
      console.log(`  Telnet Capture : 0.0.0.0:${TELNET_PORT}`);
      resolve({ ok: true, port: TELNET_PORT, message: `เปิด Telnet ดักคำสั่งที่พอร์ต ${TELNET_PORT} แล้ว` });
    });
  });
}

function stopTelnetServer() {
  return new Promise((resolve) => {
    if (!telnetServer) {
      telnetRunning = false;
      return resolve({ ok: true, message: 'ปิด Telnet แล้ว' });
    }
    telnetServer.close(() => {
      telnetServer = null;
      telnetRunning = false;
      resolve({ ok: true, message: 'ปิด Telnet แล้ว' });
    });
  });
}

// =========================================================
// 3. WINDOWS MOBILE HOTSPOT CONTROLLER (WinRT via PowerShell)
// =========================================================
function runPowerShell(script, timeoutMs = 20000) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      return resolve({ ok: false, stdout: '', stderr: 'รองรับการปล่อย Wi-Fi Hotspot เฉพาะบน Windows เท่านั้น' });
    }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: timeoutMs },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || (err ? err.message : '')).trim(),
        });
      }
    );
  });
}

async function startWindowsHotspot(ssid, password, bind19216831 = false) {
  hotspotState.busy = true;
  hotspotState.ssid = String(ssid || 'ZT_5258656bn').trim();
  hotspotState.password = String(password || '12345678');

  if (hotspotState.password.length < 8) {
    hotspotState.busy = false;
    hotspotState.lastMessage = 'รหัสผ่าน Wi-Fi ต้องยาวอย่างน้อย 8 ตัวอักษร';
    return { ok: false, message: hotspotState.lastMessage };
  }

  const adminNow = await checkIsAdmin();
  const escSsid = hotspotState.ssid.replace(/'/g, "''");
  const escPass = hotspotState.password.replace(/'/g, "''");

  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType=WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType=WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringAccessPointConfiguration, Windows.Networking.NetworkOperators, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]
function AwaitOp($op, $type) {
  $m = $asTaskGeneric.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  $t.Wait()
  return $t.Result
}
function AwaitAction($op) {
  $t = $asTaskAction.Invoke($null, @($op))
  $t.Wait()
}

$profile = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
if (-not $profile) { throw 'NO_INTERNET_PROFILE: Windows Mobile Hotspot ต้องมีการเชื่อมต่ออินเทอร์เน็ตหลัก (Wi-Fi หรือ LAN) อย่างน้อย 1 ช่อง' }

$mgr = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profile)
try {
  if ($mgr.TetheringOperationalState -eq 'On') {
    $null = AwaitOp ($mgr.StopTetheringAsync()) ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
    Start-Sleep -Milliseconds 600
  }
} catch {}

${bind19216831 && adminNow ? `
# Set Windows Mobile Hotspot native IP/DHCP scope to 192.168.3.1 (so phone gets 192.168.3.x & Gateway 192.168.3.1)
$saPath = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters'
Set-ItemProperty -Path $saPath -Name 'ScopeAddress' -Value '192.168.3.1'
Set-ItemProperty -Path $saPath -Name 'ScopeAddressBackup' -Value '192.168.3.1'
Set-ItemProperty -Path $saPath -Name 'StandaloneDhcpAddress' -Value '192.168.3.1'
try { Stop-Service -Name 'icssvc' -Force -ErrorAction SilentlyContinue } catch {}
try { Stop-Service -Name 'SharedAccess' -Force -ErrorAction SilentlyContinue } catch {}
Start-Sleep -Milliseconds 500
try { Start-Service -Name 'SharedAccess' -ErrorAction SilentlyContinue } catch {}
try { Start-Service -Name 'icssvc' -ErrorAction SilentlyContinue } catch {}
Start-Sleep -Milliseconds 700
$mgr = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profile)
netsh advfirewall firewall delete rule name="ZontesFakeBike8080" 2>$null | Out-Null
netsh advfirewall firewall add rule name="ZontesFakeBike8080" dir=in action=allow protocol=TCP localport=${HTTP_PORT} profile=any | Out-Null
netsh advfirewall firewall delete rule name="ZontesFakeBike23" 2>$null | Out-Null
netsh advfirewall firewall add rule name="ZontesFakeBike23" dir=in action=allow protocol=TCP localport=${TELNET_PORT} profile=any | Out-Null
` : ''}

$cfg = $mgr.GetCurrentAccessPointConfiguration()
$cfg.Ssid = '${escSsid}'
$cfg.Passphrase = '${escPass}'
AwaitAction ($mgr.ConfigureAccessPointAsync($cfg))
$res = AwaitOp ($mgr.StartTetheringAsync()) ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
if ($res.Status -ne 'Success') {
  throw "HOTSPOT_STATUS: $($res.Status) $($res.AdditionalErrorMessage)"
}
Write-Output "OK|$($mgr.GetCurrentAccessPointConfiguration().Ssid)"
`;

  const result = await runPowerShell(ps, 30000);
  if (!result.ok) {
    hotspotState.active = false;
    hotspotState.busy = false;
    hotspotState.lastMessage = `เปิด Hotspot ไม่สำเร็จ: ${result.stderr || result.stdout || 'กรุณาเปิด Mobile Hotspot ใน Windows Settings แล้วตั้งชื่อเป็น ' + hotspotState.ssid}`;
    return { ok: false, message: hotspotState.lastMessage, raw: result.stderr };
  }

  hotspotState.active = true;
  await new Promise((r) => setTimeout(r, 1500));
  let ifaces = getLocalInterfaces();
  let has31 = ifaces.some((x) => x.address === '192.168.3.1');
  const hsIf = ifaces.find((x) => x.isHotspotLikely) || ifaces.find((x) => x.address === '192.168.137.1');

  if (bind19216831 && adminNow && hsIf && !has31) {
    const addIpPs = `netsh interface ipv4 add address name="${hsIf.name}" address=192.168.3.1 mask=255.255.255.0 store=active | Out-Null`;
    await runPowerShell(addIpPs, 10000);
    await new Promise((r) => setTimeout(r, 500));
    ifaces = getLocalInterfaces();
    has31 = ifaces.some((x) => x.address === '192.168.3.1');
  }

  let extraMsg = '';
  if (has31) {
    hotspotState.bound19216831 = true;
    hotspotState.hotspotIp = '192.168.3.1';
    extraMsg = ' (ผูก 192.168.3.1 + เปิด Firewall พอร์ต 8080/23 สำเร็จ!)';
  } else if (bind19216831 && !adminNow) {
    hotspotState.bound19216831 = false;
    hotspotState.hotspotIp = hsIf ? hsIf.address : '192.168.137.1';
    extraMsg = ' (ยังไม่ได้ผูก 192.168.3.1 เพราะไม่ได้รันด้วยสิทธิ์ Admin)';
  } else {
    hotspotState.bound19216831 = false;
    hotspotState.hotspotIp = hsIf ? hsIf.address : '192.168.137.1';
  }

  hotspotState.busy = false;
  hotspotState.lastMessage = `เปิด Wi-Fi "${hotspotState.ssid}" สำเร็จ! พร้อมรับที่ http://${hotspotState.hotspotIp}:${HTTP_PORT}${extraMsg}`;
  return { ok: true, message: hotspotState.lastMessage, hotspot: { ...hotspotState } };
}

async function stopWindowsHotspot() {
  hotspotState.busy = true;
  const adminNow = await checkIsAdmin();
  const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType=WindowsRuntime]
$null = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType=WindowsRuntime]
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]
function AwaitOp($op, $type) {
  $m = $asTaskGeneric.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  $t.Wait()
  return $t.Result
}
$profile = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
if ($profile) {
  $mgr = [Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager]::CreateFromConnectionProfile($profile)
  $null = AwaitOp ($mgr.StopTetheringAsync()) ([Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult])
}
${adminNow ? `
$saPath = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters'
Set-ItemProperty -Path $saPath -Name 'ScopeAddress' -Value '192.168.137.1'
Set-ItemProperty -Path $saPath -Name 'ScopeAddressBackup' -Value '192.168.137.1'
Set-ItemProperty -Path $saPath -Name 'StandaloneDhcpAddress' -Value '192.168.137.1'
` : ''}
Write-Output 'STOPPED'
`;
  await runPowerShell(ps, 15000);
  hotspotState.active = false;
  hotspotState.bound19216831 = false;
  hotspotState.busy = false;
  hotspotState.lastMessage = 'ปิด Wi-Fi Hotspot และคืนค่า IP เดิมแล้ว';
  return { ok: true, message: hotspotState.lastMessage, hotspot: { ...hotspotState } };
}

function listCapturedFiles() {
  let files = [];
  try {
    const names = fs.readdirSync(DEFAULT_CAPTURE_DIR);
    for (const name of names) {
      if (name.endsWith('.meta.json')) continue;
      const full = path.join(DEFAULT_CAPTURE_DIR, name);
      let stat;
      try { stat = fs.statSync(full); } catch { continue; }
      if (!stat.isFile()) continue;
      let meta = {};
      const metaPath = `${full}.meta.json`;
      if (fs.existsSync(metaPath)) {
        try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch {}
      }
      files.push({
        fileName: name,
        size: stat.size,
        mtime: stat.mtime.toISOString(),
        format: meta.format || path.extname(name).replace('.', '').toUpperCase() || 'BIN',
        sha256: meta.sha256 || '',
        clientIp: meta.clientIp || '',
        method: meta.method || '',
        url: meta.url || '',
        originalName: meta.originalName || '',
      });
    }
    files.sort((a, b) => b.mtime.localeCompare(a.mtime));
  } catch {}
  return files;
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

// =========================================================
// 4. LOCAL CONTROL API FOR PC WEB UI (127.0.0.1:8090)
// =========================================================
const controlServer = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${CONTROL_PORT}`);
  const p = decodeURIComponent(url.pathname);

  if (req.method === 'OPTIONS') return sendHttp(res, 204, '');

  if (p === '/control/status' && req.method === 'GET') {
    await checkIsAdmin();
    const interfaces = getLocalInterfaces();
    const has19216831 = interfaces.some((i) => i.address === '192.168.3.1');
    const files = listCapturedFiles();
    return sendHttp(res, 200, JSON.stringify({
      ok: true,
      httpPort: HTTP_PORT,
      controlPort: CONTROL_PORT,
      telnetPort: TELNET_PORT,
      telnetRunning,
      telnetError,
      isAdmin,
      has19216831,
      interfaces,
      hotspot: { ...hotspotState, bound19216831: has19216831 },
      bikeState: { ...bikeState },
      captureDir: DEFAULT_CAPTURE_DIR,
      captureCount: files.length,
      logCount: requestLogs.length,
      platform: process.platform,
    }), 'application/json; charset=utf-8');
  }

  if (p === '/control/logs' && req.method === 'GET') {
    const since = Number(url.searchParams.get('since') || 0);
    const items = since > 0 ? requestLogs.filter((l) => l.id > since) : requestLogs;
    return sendHttp(res, 200, JSON.stringify({ ok: true, logs: items }), 'application/json; charset=utf-8');
  }

  if (p === '/control/logs/clear' && req.method === 'POST') {
    requestLogs.length = 0;
    return sendHttp(res, 200, JSON.stringify({ ok: true }), 'application/json; charset=utf-8');
  }

  if (p === '/control/files' && req.method === 'GET') {
    return sendHttp(res, 200, JSON.stringify({ ok: true, files: listCapturedFiles() }), 'application/json; charset=utf-8');
  }

  if (p.startsWith('/control/files/') && req.method === 'GET') {
    const name = path.basename(p.slice('/control/files/'.length));
    const full = path.join(DEFAULT_CAPTURE_DIR, name);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      return sendHttp(res, 404, 'Not found\n');
    }
    const mode = url.searchParams.get('preview') === '1';
    const data = fs.readFileSync(full);
    if (mode) {
      const sample = data.subarray(0, Math.min(data.length, 4096));
      const metaPath = `${full}.meta.json`;
      let meta = null;
      if (fs.existsSync(metaPath)) {
        try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch {}
      }
      const hex = sample.subarray(0, 256).toString('hex').match(/.{1,32}/g)?.join('\n') || '';
      return sendHttp(res, 200, JSON.stringify({
        ok: true,
        fileName: name,
        size: data.length,
        meta,
        textPreview: sample.toString('utf8').replace(/[^\x09\x0a\x0d\x20-\x7e\u0e00-\u0e7f]/g, '.'),
        hexPreview: hex,
      }), 'application/json; charset=utf-8');
    }
    return sendHttp(res, 200, data, 'application/octet-stream', {
      'Content-Disposition': `attachment; filename="${name.replace(/"/g, '')}"`,
    });
  }

  if (p.startsWith('/control/files/') && req.method === 'DELETE') {
    const name = path.basename(p.slice('/control/files/'.length));
    const full = path.join(DEFAULT_CAPTURE_DIR, name);
    if (fs.existsSync(full)) fs.unlinkSync(full);
    if (fs.existsSync(`${full}.meta.json`)) fs.unlinkSync(`${full}.meta.json`);
    return sendHttp(res, 200, JSON.stringify({ ok: true }), 'application/json; charset=utf-8');
  }

  if (p === '/control/state' && req.method === 'POST') {
    const body = await readJsonBody(req);
    for (const [k, v] of Object.entries(body || {})) {
      if (k && v !== undefined && v !== null) bikeState[k] = String(v);
    }
    return sendHttp(res, 200, JSON.stringify({ ok: true, bikeState }), 'application/json; charset=utf-8');
  }

  if (p === '/control/hotspot/start' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const out = await startWindowsHotspot(body.ssid, body.password, Boolean(body.bindIp19216831));
    return sendHttp(res, out.ok ? 200 : 400, JSON.stringify(out), 'application/json; charset=utf-8');
  }

  if (p === '/control/hotspot/stop' && req.method === 'POST') {
    const out = await stopWindowsHotspot();
    return sendHttp(res, 200, JSON.stringify(out), 'application/json; charset=utf-8');
  }

  if (p === '/control/telnet/start' && req.method === 'POST') {
    const out = await startTelnetServer();
    return sendHttp(res, out.ok ? 200 : 400, JSON.stringify(out), 'application/json; charset=utf-8');
  }

  if (p === '/control/telnet/stop' && req.method === 'POST') {
    const out = await stopTelnetServer();
    return sendHttp(res, 200, JSON.stringify(out), 'application/json; charset=utf-8');
  }

  if (p === '/control/capture/open' && req.method === 'POST') {
    if (process.platform === 'win32') {
      spawn('explorer.exe', [DEFAULT_CAPTURE_DIR], { detached: true, stdio: 'ignore' }).unref();
    }
    return sendHttp(res, 200, JSON.stringify({ ok: true, path: DEFAULT_CAPTURE_DIR }), 'application/json; charset=utf-8');
  }

  return sendHttp(res, 404, JSON.stringify({ ok: false, error: 'Not found' }), 'application/json; charset=utf-8');
});

async function main() {
  await checkIsAdmin();
  bikeServer.listen(HTTP_PORT, '0.0.0.0', () => {
    console.log('======================================================');
    console.log('  Zontes 368G Fake Bike AP & Theme Capture Helper');
    console.log('======================================================');
    console.log(`  Fake Bike HTTP : http://0.0.0.0:${HTTP_PORT}/`);
    console.log(`  PC Control API : http://127.0.0.1:${CONTROL_PORT}/control/status`);
    console.log(`  Capture Folder : ${DEFAULT_CAPTURE_DIR}`);
    console.log(`  Admin Rights   : ${isAdmin ? 'YES (รองรับ port 23 + IP 192.168.3.1)' : 'NO (โหมดทั่วไป)'}`);
    const ifs = getLocalInterfaces();
    for (const i of ifs) {
      console.log(`  Network IP     : http://${i.address}:${HTTP_PORT}/  (${i.name})`);
    }
    console.log('======================================================');
  });

  controlServer.listen(CONTROL_PORT, '127.0.0.1');
  bikeServer80.on('error', () => {});
  bikeServer80.listen(80, '0.0.0.0', () => {
    console.log('  HTTP Mirror 80 : http://0.0.0.0:80/');
  });
  startFtpServer();

  if (hasFlag('--telnet')) {
    await startTelnetServer();
  }
  if (hasFlag('--hotspot')) {
    const res = await startWindowsHotspot(hotspotState.ssid, hotspotState.password, true);
    console.log('[HOTSPOT]', res.message);
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
