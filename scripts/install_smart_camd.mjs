#!/usr/bin/env node
/**
 * Install & test standalone smart_camd (ARM64 turn-signal rear camera daemon) on Zontes 368G.
 *
 * Usage:
 *   node scripts/install_smart_camd.mjs --test        # Upload + test opening rear camera for 4s (no fb punch)
 *   node scripts/install_smart_camd.mjs --test-frame  # Upload + test opening rear camera for 4s (with fb0 center-frame transparency)
 *   node scripts/install_smart_camd.mjs --install     # Install + enable auto-start on boot + start daemon now
 *   node scripts/install_smart_camd.mjs --uninstall   # Stop & remove smart_camd cleanly
 */
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BIN_PATH = path.resolve(__dirname, '..', 'smart-cam', 'smart_camd');
const HOST = '192.168.3.1';
const PORT = 23;

const args = process.argv.slice(2);
const MODE_TEST = args.includes('--test');
const MODE_TEST_FRAME = args.includes('--test-frame');
const MODE_UNINSTALL = args.includes('--uninstall');
const FB_PUNCH = args.includes('--fb-frame') ? 'frame' : args.includes('--fb-full') ? 'full' : '0';

function connectTelnet(host, port) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    let buf = '';
    let loggedIn = false;
    const tm = setTimeout(() => reject(new Error(`Timeout connecting ${host}:${port}`)), 6000);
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

function telnetExec(sock, cmd, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const rnd = Math.floor(100000 + Math.random() * 899999);
    const marker = `ZT_DONE_${rnd}`;
    let buf = '';
    const tm = setTimeout(() => { sock.off('data', onData); reject(new Error(`Timeout: ${cmd.slice(0, 60)}`)); }, timeoutMs);
    const onData = (d) => {
      buf += d.toString('utf8');
      if (buf.includes(marker)) { clearTimeout(tm); sock.off('data', onData); resolve(buf); }
    };
    sock.on('data', onData);
    sock.write(`${cmd}; echo ZT_D""ONE_${rnd}\n`);
  });
}

function cleanOut(raw) {
  return raw.split(/\r?\n/).filter((l) => !l.includes('ZT_D""ONE_') && !l.includes('ZT_DONE_') && !l.trim().startsWith('#')).join('\n').trim();
}

async function uploadBin(sock) {
  if (!fs.existsSync(BIN_PATH)) {
    throw new Error(`Missing compiled binary: ${BIN_PATH}`);
  }
  const data = fs.readFileSync(BIN_PATH);
  const b64 = data.toString('base64');
  console.log(`[UPLOAD] Uploading smart_camd (${(data.length / 1024).toFixed(1)} KB) to /etc/zt/smart_camd...`);
  await telnetExec(sock, 'killall smart_camd 2>/dev/null; rm -f /tmp/smart_camd.b64 /etc/zt/smart_camd.new');
  const chunkSize = 1800;
  for (let i = 0; i < b64.length; i += chunkSize) {
    const chunk = b64.slice(i, i + chunkSize);
    await telnetExec(sock, `printf '%s' '${chunk}' >> /tmp/smart_camd.b64`, 8000);
  }
  const out = cleanOut(await telnetExec(sock, 'base64 -d /tmp/smart_camd.b64 > /etc/zt/smart_camd.new && mv /etc/zt/smart_camd.new /etc/zt/smart_camd && chmod 755 /etc/zt/smart_camd && rm -f /tmp/smart_camd.b64 && ls -l /etc/zt/smart_camd', 15000));
  console.log(`[UPLOAD OK] ${out}`);
}

async function main() {
  console.log(`[SMART_CAM] Connecting to ${HOST}:${PORT}...`);
  const sock = await connectTelnet(HOST, PORT);
  try {
    if (MODE_UNINSTALL) {
      await telnetExec(sock, 'killall smart_camd 2>/dev/null; rm -f /etc/zt/smart_camd /etc/zt/smart_cam.conf /tmp/smart_camd.log; sync');
      console.log('[UNINSTALL] Removed smart_camd cleanly.');
      return;
    }

    await uploadBin(sock);

    if (MODE_TEST || MODE_TEST_FRAME) {
      const punch = MODE_TEST_FRAME ? 1 : 0;
      console.log(`[TEST] Opening rear camera for 4 seconds (punch=${punch})... ดูที่หน้าจอรถได้เลยครับ!`);
      const out = cleanOut(await telnetExec(sock, `/etc/zt/smart_camd --test-open 4 ${punch} 2>&1`, 15000));
      console.log(out);
      return;
    }

    // Install config + autostart + start daemon
    const conf = [
      'enable=1',
      'cam=1',
      'hold_ms=1600',
      `fb_punch=${FB_PUNCH}`,
      'left_lamp=0011_014_79x55',
      'right_lamp=1189_014_79x55',
    ].join('\\n');
    await telnetExec(sock, `printf '${conf}\\n' > /etc/zt/smart_cam.conf; sync`);
    await telnetExec(sock, `grep -q smart_camd /etc/zt/web_start.sh 2>/dev/null || printf '\\n# Initial Zontes SMART standalone turn-signal camera\\n[ -x /etc/zt/smart_camd ] && { killall smart_camd 2>/dev/null; /etc/zt/smart_camd </dev/null >/dev/null 2>&1 & }\\n' >> /etc/zt/web_start.sh; sync`);
    await telnetExec(sock, 'killall smart_camd 2>/dev/null; /etc/zt/smart_camd </dev/null >/dev/null 2>&1 & sleep 1; pidof smart_camd && echo SMART_CAMD_RUNNING');
    console.log('[DONE] smart_camd installed & running! ลองเปิดไฟเลี้ยวซ้าย/ขวาที่รถได้เลยครับ');
  } finally {
    sock.end();
  }
}

main().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
