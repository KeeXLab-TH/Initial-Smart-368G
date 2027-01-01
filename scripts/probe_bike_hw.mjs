#!/usr/bin/env node
/**
 * Read-only hardware & DVR IPC probe for Zontes 368G Linux (192.168.3.1:23).
 * Inspects factory /tmp/DVR_Server command format and live turn-signal lamp IDs in /tmp/zt_live.
 * Does NOT modify any files on the bike.
 */
import net from 'node:net';

const HOST = process.argv.includes('--host') ? process.argv[process.argv.indexOf('--host') + 1] : '192.168.3.1';
const PORT = 23;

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

function telnetExec(sock, cmd, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const rnd = Math.floor(100000 + Math.random() * 899999);
    const marker = `ZT_DONE_${rnd}`;
    let buf = '';
    const tm = setTimeout(() => { sock.off('data', onData); reject(new Error(`Timeout: ${cmd}`)); }, timeoutMs);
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

async function main() {
  console.log(`[PROBE] Connecting to ${HOST}:${PORT}...`);
  const sock = await connectTelnet(HOST, PORT);
  try {
    const cmds = [
      ['DVR SOCKET COMMAND STRINGS', 'strings /usr/bin/DVR 2>/dev/null | grep -iE "DVR_SHOW|openDVR|closeDVR|LocalSocket|readClient|readyRead|switchShow|cameraView|cmd|type|action" | head -n 80'],
      ['LAUNCHER DVRCONTROL STRINGS', 'strings /usr/bin/Launcher 2>/dev/null | grep -C 2 -E "openDVR|closeDVR|DVR_Server" | head -n 60'],
      ['CONFIG_CAMERA.INI', 'cat /etc/configl/config_camera.ini 2>/dev/null | head -n 40'],
    ];
    for (const [title, cmd] of cmds) {
      const out = cleanOut(await telnetExec(sock, cmd, 20000));
      console.log(`\n===== ${title} =====`);
      console.log(out || '(empty)');
    }

    console.log('\n===== WATCHING TURN SIGNALS (12 วินาที) =====');
    console.log('กรุณาเปิดไฟเลี้ยวซ้าย 3 วิ แล้วเปิดไฟเลี้ยวขวา 3 วิ ตอนนี้เลยครับ...');
    const seen = new Set();
    for (let i = 0; i < 24; i++) {
      const raw = cleanOut(await telnetExec(sock, 'grep -E "^(lamps=|lampn=|turn|blink|left|right|sig)" /tmp/zt_live 2>/dev/null', 3000));
      if (raw && !seen.has(raw)) {
        seen.add(raw);
        console.log(`[t=${(i * 0.5).toFixed(1)}s] ${raw.replace(/\n/g, ' | ')}`);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  } finally {
    sock.end();
  }
}

main().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
