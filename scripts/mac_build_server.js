#!/usr/bin/env node
/**
 * Minimal MacBook Build Server for Initial Zontes SMART (/compile).
 * Run on your MacBook inside the repo root:
 *   node scripts/mac_build_server.js
 *
 * Exposes:
 *   GET  /status  -> { ok: true, host, xcode }
 *   POST /build   -> { target: "ipa" | "ota" | "wasm" | "web" }
 */
'use strict';
const http = require('http');
const os = require('os');
const { exec } = require('child_process');

const PORT = Number(process.env.PORT || 9090);

const COMMANDS = {
  wasm: 'wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm',
  web: 'npm run build',
  ota: 'wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm && npx vite build --base=./ && (cd dist && zip -r ../bundle.zip .) && shasum -a 256 bundle.zip',
  ipa: 'wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm && npm run build && npx cap sync ios && xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -sdk iphoneos -derivedDataPath build CODE_SIGNING_ALLOWED=NO build',
};

function send(res, code, body, ctype = 'application/json; charset=utf-8') {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': ctype,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(data);
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain');

  if (req.method === 'GET' && req.url.startsWith('/status')) {
    exec('xcodebuild -version | head -n 1', (err, out) => {
      send(res, 200, {
        ok: true,
        host: os.hostname(),
        platform: process.platform,
        xcode: err ? 'Xcode CLI' : out.trim(),
      });
    });
    return;
  }

  if (req.method === 'POST' && req.url.startsWith('/build')) {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      let target = 'web';
      try {
        const parsed = JSON.parse(raw || '{}');
        if (COMMANDS[parsed.target]) target = parsed.target;
      } catch {}
      const cmd = COMMANDS[target];
      console.log(`[BUILD] target=${target} -> ${cmd}`);
      exec(cmd, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) {
          return send(res, 500, `${err.message}\n${stderr || stdout}`.slice(-4000), 'text/plain; charset=utf-8');
        }
        send(res, 200, (stdout || 'Build completed').slice(-4000), 'text/plain; charset=utf-8');
      });
    });
    return;
  }

  send(res, 404, { error: 'Not Found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`MacBook Build Server listening on http://0.0.0.0:${PORT}`);
});
