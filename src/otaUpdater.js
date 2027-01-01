/**
 * Self-hosted In-App Hot Update (OTA) module for Initial Zontes SMART.
 * Uses @capgo/capacitor-updater (Capacitor 6) + GitHub Releases ("ota-latest").
 *
 * Safety guarantees:
 * - Calls notifyAppReady() on launch so native auto-rollback kicks in if a bad bundle crashes.
 * - Compares semantic versions numerically (never downgrades or re-downloads the same version).
 * - Only runs inside native Capacitor iOS/Android shell (silent no-op on web browsers).
 * - No third-party telemetry (statsUrl is disabled in capacitor.config.json).
 */

export const OTA_RELEASE_API_URL =
  'https://api.github.com/repos/KeeXLab-TH/Initial-Zontes-SMART/releases/tags/ota-latest';

export const OTA_MANIFEST_URL =
  'https://github.com/KeeXLab-TH/Initial-Zontes-SMART/releases/download/ota-latest/ota-manifest.json';

export const APP_BUILTIN_VERSION = '1.4.17';

function isNative() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

export function compareVersions(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function getPlugin() {
  if (!isNative()) return null;
  const mod = await import('@capgo/capacitor-updater');
  return mod.CapacitorUpdater;
}

export async function notifyOtaAppReady() {
  try {
    const updater = await getPlugin();
    if (!updater) return null;
    await updater.notifyAppReady();
    const cur = await updater.current();
    return cur?.bundle?.version || APP_BUILTIN_VERSION;
  } catch {
    return APP_BUILTIN_VERSION;
  }
}

export async function fetchOtaManifest(signal) {
  // Primary: CORS-free GitHub Releases API (never blocked by iOS WKWebView 302 CORS redirect)
  try {
    const apiRes = await fetch(`${OTA_RELEASE_API_URL}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
      signal,
    });
    if (apiRes.ok) {
      const rel = await apiRes.json();
      if (rel && rel.body) {
        try {
          const parsed = JSON.parse(rel.body.trim());
          if (parsed && parsed.version && parsed.url) return parsed;
        } catch {}
      }
      const zipAsset = Array.isArray(rel?.assets)
        ? rel.assets.find((a) => a.name === 'bundle.zip')
        : null;
      if (zipAsset?.browser_download_url) {
        const ts = rel.published_at || zipAsset.updated_at || '';
        const runVer = ts ? `1.4.${Math.floor(new Date(ts).getTime() / 1000)}` : '1.4.999';
        return {
          version: runVer,
          url: zipAsset.browser_download_url,
          checksum: zipAsset.digest ? String(zipAsset.digest).replace(/^sha256:/, '') : undefined,
          notes: `Hot Update (${ts})`,
          updatedAt: ts,
        };
      }
    }
  } catch {}

  // Fallback: direct manifest URL
  const res = await fetch(`${OTA_MANIFEST_URL}?t=${Date.now()}`, {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(`OTA manifest HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !data.version || !data.url) {
    throw new Error('Invalid OTA manifest format');
  }
  return data;
}

export async function checkForOtaUpdate() {
  if (!isNative()) {
    return { available: false, reason: 'web', currentVersion: APP_BUILTIN_VERSION };
  }
  const updater = await getPlugin();
  let currentVersion = APP_BUILTIN_VERSION;
  try {
    const cur = await updater.current();
    if (cur?.bundle?.version && cur.bundle.version !== 'builtin') {
      currentVersion = cur.bundle.version;
    }
  } catch {}

  const manifest = await fetchOtaManifest();
  const hasNewer = compareVersions(manifest.version, currentVersion) > 0;
  return {
    available: hasNewer,
    currentVersion,
    manifest,
  };
}

export async function downloadAndApplyOta(manifest, onProgress) {
  const updater = await getPlugin();
  if (!updater) throw new Error('OTA update is only available inside the installed app.');

  let listener = null;
  try {
    listener = await updater.addListener('download', (ev) => {
      if (typeof onProgress === 'function' && ev && typeof ev.percent === 'number') {
        onProgress(Math.max(0, Math.min(100, Math.round(ev.percent))));
      }
    });
  } catch {}

  try {
    const bundle = await updater.download({
      url: manifest.url,
      version: manifest.version,
      checksum: manifest.checksum || undefined,
    });
    if (typeof onProgress === 'function') onProgress(100);
    return bundle;
  } finally {
    if (listener && typeof listener.remove === 'function') {
      try { await listener.remove(); } catch {}
    }
  }
}

export async function activateOtaBundle(bundle) {
  const updater = await getPlugin();
  if (!updater || !bundle) return false;
  await updater.set(bundle);
  return true;
}
