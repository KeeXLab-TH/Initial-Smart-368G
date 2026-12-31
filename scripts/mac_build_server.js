#!/usr/bin/env node
/**
 * MacBook Build & GitHub Release Server for Initial Zontes SMART (/compile).
 * Run on your MacBook inside the repo root:
 *   node scripts/mac_build_server.js
 *
 * Endpoints:
 *   GET  /status   -> { ok, host, xcode, stage }
 *   POST /release  -> { version: "v1.4.1", notes: "...", target: "all"|"ipa"|"ota" }
 */
'use strict';
const http = require('http');
const os = require('os');
const { exec } = require('child_process');

const PORT = Number(process.env.PORT || 9090);
let currentStage = 'idle';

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

function runShell(cmd, stage) {
  currentStage = stage;
  console.log(`[${stage}] ${cmd}`);
  return new Promise((resolve, reject) => {
    exec(cmd, { maxBuffer: 20 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${stage}: ${err.message}\n${stderr || stdout}`.slice(-4000)));
      else resolve(stdout || '');
    });
  });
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
        stage: currentStage,
      });
    });
    return;
  }

  if (req.method === 'POST' && (req.url.startsWith('/release') || req.url.startsWith('/build'))) {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', async () => {
      try {
        const body = JSON.parse(raw || '{}');
        const ver = String(body.version || 'v1.4.1').replace(/[^a-zA-Z0-9._-]/g, '');
        const notes = String(body.notes || `Release ${ver}`).replace(/"/g, "'");
        const target = ['all', 'ipa', 'ota'].includes(body.target) ? body.target : 'all';

        const logs = [];
        logs.push(await runShell('git pull --ff-only', 'git-pull'));
        logs.push(await runShell('wasm-pack build wasm-engine --target web --release --out-dir ../src/wasm', 'wasm'));

        const assets = [];
        if (target === 'all' || target === 'ota') {
          logs.push(await runShell('npx vite build --base=./ && rm -f bundle.zip && (cd dist && zip -r ../bundle.zip .)', 'ota-bundle'));
          assets.push('bundle.zip');
        }

        if (target === 'all' || target === 'ipa') {
          logs.push(await runShell('npm run build', 'web-build'));
          logs.push(await runShell('([ -d ios ] || npx cap add ios || true) && perl -i -pe "s/^#?\\s*platform\\s+:ios,\\s*[\'\\"]\\d+(?:\\.\\d+)?[\'\\"]/platform :ios, \'14.0\'/" ios/App/Podfile && npx cap sync ios', 'cap-sync'));
          logs.push(await runShell('xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -sdk iphoneos -derivedDataPath build CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" clean build', 'xcode-build'));
          logs.push(await runShell('rm -rf Payload InitialZontesSMART.ipa && mkdir -p Payload && cp -r build/Build/Products/Release-iphoneos/App.app Payload/ && zip -r InitialZontesSMART.ipa Payload', 'package-ipa'));
          assets.push('InitialZontesSMART.ipa');
        }

        logs.push(await runShell(`git tag -fa ${ver} -m "${notes}" && git push -f origin ${ver}`, 'git-tag'));
        logs.push(await runShell(`gh release create ${ver} ${assets.join(' ')} --title "${ver}" --notes "${notes}" || gh release upload ${ver} ${assets.join(' ')} --clobber`, 'gh-release'));

        currentStage = 'done';
        send(res, 200, `Release ${ver} published (${assets.join(', ')})!\n`, 'text/plain; charset=utf-8');
      } catch (e) {
        currentStage = 'error';
        send(res, 500, e.message, 'text/plain; charset=utf-8');
      }
    });
    return;
  }

  send(res, 404, { error: 'Not Found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`MacBook Build & Release Server listening on http://0.0.0.0:${PORT}`);
});
