#!/usr/bin/env node
/**
 * Push clean Initial Zontes SMART theme package + minimal 8080 API web to the real bike over Telnet (192.168.3.1:23).
 * Replaces old 8080 web UI bloat with a minimal Initial Zontes SMART status page while keeping all 80 themes + fonts + web.sh API.
 *
 * Usage:
 *   node scripts/push_to_bike_telnet.mjs
 *   node scripts/push_to_bike_telnet.mjs --host 192.168.3.1 --port 23 --http-port 8080
 */

import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const args = process.argv.slice(2);
const getArg = (f, d) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };

const HOST = getArg('--host', '192.168.3.1');
const TELNET_PORT = Number(getArg('--port', '23'));
const HTTP_PORT = Number(getArg('--http-port', '8080'));
const DRY_RUN = args.includes('--dry-run');
const REPAIR_ONLY = args.includes('--repair');
const CHECK_ONLY = args.includes('--check');
const NO_REBOOT = args.includes('--no-reboot');

const ZT_DIR = path.resolve(__dirname, '..', '..', 'zt_work');
const PUB_TH = path.resolve(__dirname, '..', 'public', 'th');
const PUB_FONTS = path.resolve(__dirname, '..', 'public', 'fonts');

const MINIMAL_INDEX_HTML = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Initial Zontes SMART · Bike API</title>
<style>body{font-family:system-ui,sans-serif;background:#0b1220;color:#e2e8f0;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:20px}
.card{max-width:420px;width:100%;background:#111b2e;border:1px solid #233354;border-radius:18px;padding:22px;text-align:center}
h1{font-size:19px;margin:0 0 8px;color:#38bdf8}p{font-size:13px;color:#94a3b8;line-height:1.5;margin:0 0 14px}
code{background:#09101d;padding:3px 7px;border-radius:6px;color:#f8fafc}</style></head>
<body><div class="card"><h1>Initial Zontes SMART</h1><p>Bike Theme &amp; Telemetry API (port 8080) พร้อมใช้งานแล้ว</p>
<p>กรุณาควบคุมและเลือกธีมจากแอป <b>Initial Zontes SMART</b> บนมือถือ</p>
<p><code>/state</code> · <code>/live</code> · <code>/set</code> · <code>/sys</code></p></div></body></html>`;

function writeOctal(val, len) {
  const s = val.toString(8).padStart(len - 1, '0') + '\0';
  return Buffer.from(s, 'ascii');
}

function createTarBuffer(files) {
  const chunks = [];
  for (const { name, data, mode = 0o644 } of files) {
    const hdr = Buffer.alloc(512, 0);
    let fileName = name.replace(/\\/g, '/').replace(/^\/+/, '');
    let prefix = '';
    if (Buffer.byteLength(fileName) > 100) {
      const idx = fileName.lastIndexOf('/');
      if (idx > 0) {
        prefix = fileName.slice(0, idx);
        fileName = fileName.slice(idx + 1);
      }
    }
    hdr.write(fileName.slice(0, 100), 0, 'utf8');
    writeOctal(mode, 8).copy(hdr, 100);
    writeOctal(0, 8).copy(hdr, 108);
    writeOctal(0, 8).copy(hdr, 116);
    writeOctal(data.length, 12).copy(hdr, 124);
    writeOctal(Math.floor(Date.now() / 1000), 12).copy(hdr, 136);
    hdr.fill(0x20, 148, 156);
    hdr[156] = 0x30; // '0' regular file
    Buffer.from('ustar\0', 'ascii').copy(hdr, 257);
    Buffer.from('00', 'ascii').copy(hdr, 263);
    if (prefix) hdr.write(prefix.slice(0, 155), 345, 'utf8');
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += hdr[i];
    hdr.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
    chunks.push(hdr);
    if (data.length > 0) {
      chunks.push(data);
      const pad = (512 - (data.length % 512)) % 512;
      if (pad > 0) chunks.push(Buffer.alloc(pad, 0));
    }
  }
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

function collectFiles() {
  const list = [];
  const addFile = (rel, abs, mode = 0o644) => {
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      list.push({ name: rel, data: fs.readFileSync(abs), mode });
    }
  };
  for (const s of ['web.sh', 'web_start.sh', 'wifi.sh', 'zt_start.sh', 'camflip.sh']) {
    addFile(s, path.join(ZT_DIR, s), 0o755);
  }
  addFile('libsdk_camera_flipH.so', path.join(ZT_DIR, 'libsdk_camera_flipH.so'), 0o755);
  list.push({ name: 'www/index.html', data: Buffer.from(MINIMAL_INDEX_HTML, 'utf8'), mode: 0o644 });
  list.push({ name: 'www/zt_ver.txt', data: Buffer.from('full 1.4.8-smart\n', 'utf8'), mode: 0o644 });

  const walk = (rootDir, prefix, skipFactory = false) => {
    if (!fs.existsSync(rootDir)) return;
    for (const ent of fs.readdirSync(rootDir, { withFileTypes: true })) {
      if (skipFactory && /^factory_/.test(ent.name)) continue;
      const abs = path.join(rootDir, ent.name);
      const rel = `${prefix}/${ent.name}`;
      if (ent.isDirectory()) walk(abs, rel, false);
      else if (ent.isFile()) list.push({ name: rel, data: fs.readFileSync(abs), mode: 0o644 });
    }
  };
  walk(PUB_TH, 'th', true);
  walk(PUB_FONTS, 'fonts', false);
  return list;
}

function telnetExec(sock, cmd, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const rnd = Math.floor(100000 + Math.random() * 899999);
    const marker = `ZT_DONE_${rnd}`;
    let buf = '';
    const tm = setTimeout(() => {
      sock.off('data', onData);
      reject(new Error(`Telnet timeout on: ${cmd.slice(0, 60)}`));
    }, timeoutMs);
    const onData = (d) => {
      buf += d.toString('utf8');
      if (buf.includes(marker)) {
        clearTimeout(tm);
        sock.off('data', onData);
        resolve(buf);
      }
    };
    sock.on('data', onData);
    // Split marker with "" so telnetd's command echo never matches marker before command completes!
    sock.write(`${cmd}; echo ZT_D""ONE_${rnd}\n`);
  });
}

function connectTelnet(host, port) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    let buf = '';
    let loggedIn = false;
    const tm = setTimeout(() => reject(new Error(`Cannot connect Telnet ${host}:${port}`)), 6000);
    sock.on('error', (e) => { clearTimeout(tm); reject(e); });
    sock.on('data', (d) => {
      buf += d.toString('utf8');
      if (!loggedIn && /login:/i.test(buf)) {
        loggedIn = true;
        sock.write('root\n');
        buf = '';
      } else if (loggedIn && /#\s*$/.test(buf)) {
        clearTimeout(tm);
        sock.removeAllListeners('data');
        resolve(sock);
      }
    });
  });
}

async function main() {
  if (CHECK_ONLY) {
    console.log(`[CHECK] Connecting to ${HOST}:${TELNET_PORT}...`);
    const sock = await connectTelnet(HOST, TELNET_PORT);
    try {
      const out = await telnetExec(sock, 'echo "=== THEME ==="; cat /etc/zt/theme 2>/dev/null; echo "=== TH COUNT ==="; ls -1 /etc/zt/th 2>/dev/null | wc -l; echo "=== FONTS COUNT ==="; ls -1 /etc/zt/fonts 2>/dev/null | wc -l; echo "=== LAUNCHER ==="; pidof Launcher; grep -c zt_theme.so /proc/$(pidof Launcher | cut -d" " -f1)/maps 2>/dev/null; echo "=== WEB LOG ==="; tail -n 10 /etc/zt/web.log 2>/dev/null; echo "=== THEME LOG ==="; tail -n 15 /tmp/zt_theme.log 2>/dev/null');
      console.log(out);
    } finally {
      sock.end();
    }
    return;
  }

  if (REPAIR_ONLY) {
    console.log(`[TELNET] Connecting to ${HOST}:${TELNET_PORT} for 8080 repair...`);
    const sock = await connectTelnet(HOST, TELNET_PORT);
    try {
      const chk = await telnetExec(sock, 'killall inetd 2>/dev/null; sleep 1; rm -f /tmp/zt_smart.tar* /tmp/zt_pu.tar* /tmp/zt_wu.tar* /tmp/zt_pics.tar* /tmp/ztx.conf /tmp/ztin.sh /tmp/zt_web.conf; chmod 755 /etc/zt/*.sh 2>/dev/null; ls -l /etc/zt/web.sh /etc/zt/web_start.sh; sh -n /etc/zt/web.sh 2>&1 || echo WEB_SH_ERR');
      console.log(chk);
      const st = await telnetExec(sock, 'sh /etc/zt/web_start.sh; sleep 1; netstat -ltn 2>/dev/null | grep 8080 || echo NO_8080');
      console.log(st);
      const r = await fetch(`http://${HOST}:${HTTP_PORT}/state`);
      console.log(`[HTTP ${r.status}]`, (await r.text()).trim());
    } finally {
      sock.end();
    }
    return;
  }

  const files = collectFiles();
  const tarBuf = createTarBuffer(files);
  const md5 = crypto.createHash('md5').update(tarBuf).digest('hex');
  console.log(`[PKG] Built clean Initial Zontes SMART package: ${files.length} files, ${(tarBuf.length / 1048576).toFixed(2)} MB (md5=${md5})`);
  if (DRY_RUN) return;

  console.log(`[TELNET] Connecting to ${HOST}:${TELNET_PORT}...`);
  const sock = await connectTelnet(HOST, TELNET_PORT);
  try {
    await telnetExec(sock, 'killall inetd 2>/dev/null; sleep 1; rm -rf /tmp/zt_smart.tar* /tmp/zt_pu.tar* /tmp/zt_wu.tar* /tmp/zt_pics.tar* /tmp/zt_pn /tmp/zt_wn /tmp/ztx.conf /tmp/ztin.sh /tmp/zt_web.conf; echo FREE');
    await telnetExec(sock, `echo 'cat > /tmp/zt_smart.tar.tmp' > /tmp/ztin.sh`);
    await telnetExec(sock, `echo '9500 stream tcp nowait root /bin/sh sh /tmp/ztin.sh' > /tmp/ztx.conf`);
    await telnetExec(sock, `echo '9501 stream tcp nowait root /bin/busybox md5sum /tmp/zt_smart.tar.tmp' >> /tmp/ztx.conf`);
    await telnetExec(sock, `/usr/sbin/inetd /tmp/ztx.conf; sleep 1`);

    console.log(`[UPLOAD] Streaming ${(tarBuf.length / 1048576).toFixed(2)} MB to ${HOST}:9500...`);
    await new Promise((resolve, reject) => {
      const up = net.createConnection({ host: HOST, port: 9500 }, () => {
        up.end(tarBuf);
      });
      up.on('close', resolve);
      up.on('error', reject);
    });

    const remoteMd5 = await new Promise((resolve, reject) => {
      const m = net.createConnection({ host: HOST, port: 9501 });
      let s = '';
      m.on('data', (d) => { s += d.toString('utf8'); });
      m.on('end', () => resolve(s.trim()));
      m.on('error', reject);
    });
    console.log(`[VERIFY] Remote md5: ${remoteMd5}`);
    if (!remoteMd5.startsWith(md5)) throw new Error(`MD5 mismatch! local=${md5} remote=${remoteMd5}`);

    await telnetExec(sock, 'killall inetd 2>/dev/null; sleep 1; rm -f /tmp/ztx.conf /tmp/ztin.sh');
    await telnetExec(sock, 'mv /tmp/zt_smart.tar.tmp /tmp/zt_smart.tar && sync');
    console.log(`[INSTALL] Cleaning old duplicates & extracting to /etc/zt (waiting for full tar xf)...`);
    const extOut = await telnetExec(sock, 'mkdir -p /etc/zt/mine_keep; for n in 1 2 3; do [ -d /etc/zt/th/mine$n ] && rm -rf /etc/zt/mine_keep/mine$n && mv /etc/zt/th/mine$n /etc/zt/mine_keep/; done; find /etc/zt/www -mindepth 1 ! -name zt_set.txt -exec rm -rf {} + 2>/dev/null; rm -rf /etc/zt/th /etc/zt/fonts; tar xf /tmp/zt_smart.tar -C /etc/zt && chmod 755 /etc/zt/*.sh && echo TAR_OK || echo TAR_FAIL; for n in 1 2 3; do [ -d /etc/zt/mine_keep/mine$n ] && mv /etc/zt/mine_keep/mine$n /etc/zt/th/; done; rmdir /etc/zt/mine_keep 2>/dev/null; rm -f /tmp/zt_smart.tar; sync; echo "TH_COUNT=$(ls -1 /etc/zt/th 2>/dev/null | wc -l) FONTS_COUNT=$(ls -1 /etc/zt/fonts 2>/dev/null | wc -l)"', 180000);
    console.log(extOut.split('\n').filter((l) => /TAR_|TH_COUNT/.test(l)).join('\n'));
    if (!extOut.includes('TAR_OK')) throw new Error('tar xf failed on bike!');
    await telnetExec(sock, 'killall inetd 2>/dev/null; sleep 1; rm -f /tmp/zt_web.conf; sh /etc/zt/web_start.sh; sleep 1; netstat -ltn 2>/dev/null | grep 8080 || echo NO_8080');
    console.log(`[DONE] Bike updated! Checking http://${HOST}:${HTTP_PORT}/state ...`);
    const stRes = await fetch(`http://${HOST}:${HTTP_PORT}/state`);
    console.log(await stRes.text());
    if (!NO_REBOOT) {
      console.log(`[REBOOT] Rebooting bike TFT screen 1x so Launcher loads fresh themes...`);
      await telnetExec(sock, 'sync; (sleep 1; reboot) </dev/null >/dev/null 2>&1 &', 8000);
    }
  } finally {
    sock.end();
  }
}

main().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
