import React, { useEffect, useRef } from 'react';

const W = 1280;
const H = 720;
const ASSET_BASE =
  typeof window !== 'undefined' && window.location.pathname.startsWith('/Initial-Zontes-SMART')
    ? '/Initial-Zontes-SMART/'
    : '/';

const FONT_FAMILIES = {
  BarlowCondensed: '"BarlowCondensed", "Noto Sans Thai", sans-serif',
  ChakraPetch: '"ChakraPetch", "Noto Sans Thai", sans-serif',
  Rajdhani: '"Rajdhani", "Noto Sans Thai", sans-serif',
  Barlow: '"Barlow", "Noto Sans Thai", sans-serif',
  Exo2: '"Exo2", "Noto Sans Thai", sans-serif',
  BebasNeue: '"BebasNeue", "Noto Sans Thai", sans-serif',
  Kanit: '"Kanit", "Noto Sans Thai", sans-serif',
  IBMPlexSansThai: '"IBMPlexSansThai", "Noto Sans Thai", sans-serif',
};

function cssFont(fontId) {
  return FONT_FAMILIES[fontId] || `"${fontId}", "Noto Sans Thai", sans-serif`;
}

let fontTablePromise = null;
const loadedFontFaces = new Map();

function loadFontTable() {
  if (!fontTablePromise) {
    fontTablePromise = fetch(`${ASSET_BASE}font_table.json`, { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []);
  }
  return fontTablePromise;
}

function ensureBikeFont(fontFileBase) {
  if (!fontFileBase || typeof FontFace === 'undefined') return Promise.resolve();
  if (loadedFontFaces.has(fontFileBase)) return loadedFontFaces.get(fontFileBase);
  const fam = `ZTF_${fontFileBase}`;
  const ff = new FontFace(fam, `url(${ASSET_BASE}fonts/${fontFileBase}.ttf)`);
  const p = ff.load()
    .then((loaded) => {
      document.fonts.add(loaded);
      return fam;
    })
    .catch(() => null);
  loadedFontFaces.set(fontFileBase, p);
  return p;
}

function rowFontSpec(r, fontOverride, fontTable) {
  const fs = Math.max(10, r.fsize || 24);
  if (fontOverride && fontOverride !== 'auto') {
    return `700 ${fs}px ${cssFont(fontOverride)}`;
  }
  const idx = typeof r.fidx === 'number' ? (r.fidx & 0xff) : -1;
  const name = fontTable && idx >= 0 && idx < fontTable.length ? fontTable[idx] : '';
  if (name) {
    return `400 ${fs}px "ZTF_${name}", "BarlowCondensed", "Noto Sans Thai", sans-serif`;
  }
  return `700 ${fs}px "BarlowCondensed", "Noto Sans Thai", sans-serif`;
}

function isUnitText(t) {
  return t === 'km' || t === 'KM' || t === 'km/L' || t === 'KM/L' || t === 'L' || t === 'V' || t === 'h' || t === 'psi' || t === 'PSI' || t === '°C' || t === 'KM/H' || t === 'km/h' || t === 'RPM' || t === 'rpm';
}

function resolveTemplate(tpl, v, swapAlt = false) {
  if (!tpl) return '';
  let s = tpl;
  if (s.includes('\u0001')) {
    const parts = s.split('\u0001');
    s = swapAlt && parts.length > 1 ? parts[1] : parts[0];
  }
  return s.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (v[k] !== undefined ? v[k] : `{${k}}`));
}

export default function DashboardCanvas({
  wasm,
  themeSpec,
  themeId,
  mode,
  screen,
  font,
  telemetry,
  rawState,
  layers,
  userBg,
  animAngle,
  canvasRefExternal,
  turnSignal = 'off', // 'off' | 'l' | 'r'
  camView = 'frame',  // 'frame' | 'full'
  camEnabled = true,
  blinkOn = true,
}) {
  const localRef = useRef(null);
  const cvRef = canvasRefExternal || localRef;
  const imgCacheRef = useRef({});
  const pxCacheRef = useRef({});
  const gaugeCanvasRef = useRef(null);

  if (!gaugeCanvasRef.current) {
    gaugeCanvasRef.current = document.createElement('canvas');
  }

  function loadImg(url) {
    if (!url) return Promise.resolve(null);
    const cache = imgCacheRef.current;
    if (cache[url] !== undefined) return Promise.resolve(cache[url]);
    return new Promise((resolve) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => { cache[url] = im; resolve(im); };
      im.onerror = () => { cache[url] = null; resolve(null); };
      im.src = url;
    });
  }

  function getImageRGBA(im, w, h, key) {
    const cache = pxCacheRef.current;
    if (cache[key]) return cache[key];
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');
    cx.drawImage(im, 0, 0, w, h);
    const data = cx.getImageData(0, 0, w, h).data;
    cache[key] = data;
    return data;
  }

  function drawGaugeWithWasm(ctx, im, thrIm, row, pct, key) {
    const { x, y, w, h } = row;
    const p = Math.max(0, Math.min(1, pct));
    if (p <= 0.004 || !im) return;

    if (thrIm && wasm && typeof wasm.apply_threshold_mask === 'function') {
      const src = getImageRGBA(im, w, h, `src:${key}`);
      const thr = getImageRGBA(thrIm, w, h, `thr:${key}`);
      const masked = wasm.apply_threshold_mask(src, thr, p);
      const gc = gaugeCanvasRef.current;
      gc.width = w;
      gc.height = h;
      const gctx = gc.getContext('2d');
      const imgData = gctx.createImageData(w, h);
      imgData.data.set(masked);
      gctx.putImageData(imgData, 0, 0);
      ctx.drawImage(gc, x, y, w, h);
      return;
    }

    // Pure JS fallback (identical math) if WASM still initializing
    if (thrIm) {
      const src = getImageRGBA(im, w, h, `src:${key}`);
      const thr = getImageRGBA(thrIm, w, h, `thr:${key}`);
      const gc = gaugeCanvasRef.current;
      gc.width = w;
      gc.height = h;
      const gctx = gc.getContext('2d');
      const imgData = gctx.createImageData(w, h);
      const dst = imgData.data;
      const cutoff = p * 255;
      for (let i = 0; i < src.length; i += 4) {
        const gray = thr[i + 3] < 16 ? 255 : (thr[i] + thr[i + 1] + thr[i + 2]) / 3;
        if (src[i + 3] > 0 && gray <= cutoff) {
          dst[i] = src[i];
          dst[i + 1] = src[i + 1];
          dst[i + 2] = src[i + 2];
          dst[i + 3] = src[i + 3];
        }
      }
      gctx.putImageData(imgData, 0, 0);
      ctx.drawImage(gc, x, y, w, h);
      return;
    }

    // Fallback (identical to emulator.html) when a theme gauge has no *_thr.png mask
    ctx.save();
    if (w > h * 2.4) {
      ctx.beginPath();
      ctx.rect(x, y, w * p, h);
      ctx.clip();
      ctx.drawImage(im, x, y, w, h);
    } else {
      const cx = x + w / 2;
      const cy = y + h * 0.62;
      const rad = Math.max(w, h) * 0.95;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, rad, Math.PI * 0.85, Math.PI * (0.85 + 1.30 * p), false);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(im, x, y, w, h);
    }
    ctx.restore();
  }

  function drawRowBox(ctx, r) {
    ctx.save();
    ctx.strokeStyle = r.kind === 'gauge' ? '#fb923c' : r.kind === 'anim' ? '#c084fc' : '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }

  function drawExactTextRows(ctx, rows, v, m, fontTable) {
    const skip = {};
    let lastLeftRow = null; // { y, right } for anti-overlap on adjacent b3=0 unit labels
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.kind !== 'text' || !r.text || skip[i]) continue;

      const alLo = (r.align || 0) & 0xff;
      const b3 = typeof r.b3 === 'number' ? r.b3 : 1; // 0=left, 1=center, 2=right
      const color =
        r.text === '{bstat}' && v.battWarn
          ? '#EF4444'
          : (m === 's' && r.colS) ? r.colS : (r.colT || '#FFFFFF');
      const fs = Math.max(10, r.fsize || 24);
      let drawY = (r.baseY && r.baseY > r.y && r.baseY < r.y + r.h + 40) ? r.baseY : (r.y + r.h * 0.78);
      if (themeId === 'bigdial' && (r.text === '{ttf} °C' || r.text === '{ttr} °C')) {
        drawY -= 5;
      }
      const isDashPillTheme = themeId === 'dashgreen' || themeId === 'dashblue' || themeId === 'nobggreen' || themeId === 'nobgblue';
      if (isDashPillTheme && r.y === 150 && r.h === 70) {
        drawY += 7;
      }
      if (themeId === 'slope' && r.y === 666) {
        drawY = 694;
      }
      const resolveRowText = (row) => {
        if (row.text === 'LIMIT {lim}' && !layers.limit) return 'LIMIT --';
        return resolveTemplate(row.text, v, false);
      };
      const str = resolveRowText(r);

      // Multi-segment inline run: alLo > 1 consumes the next (alLo - 1) text rows with (align & 0xff) === 0
      if (alLo > 1) {
        const parts = [{ row: r, text: str, fs, color, gap: 0 }];
        let need = alLo - 1;
        let k = i + 1;
        while (need > 0 && k < rows.length) {
          const nr = rows[k];
          if (nr.kind === 'text' && ((nr.align || 0) & 0xff) === 0) {
            skip[k] = true;
            const nColor =
              nr.text === '{bstat}' && v.battWarn
                ? '#EF4444'
                : (m === 's' && nr.colS) ? nr.colS : (nr.colT || '#A0AAB8');
            parts.push({
              row: nr,
              text: resolveRowText(nr),
              fs: Math.max(10, nr.fsize || 20),
              color: nColor,
              gap: (nr.padX || 0) + (themeId === 'bigtower' && nr.text === '{bstat}' ? 10 : 0),
            });
            need -= 1;
          }
          k += 1;
        }
        ctx.save();
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        let totalW = 0;
        for (const p of parts) {
          ctx.font = rowFontSpec(p.row, font, fontTable);
          p.w = ctx.measureText(p.text).width;
          totalW += p.w + p.gap;
        }
        const availW = Math.max(20, r.w || 1280);
        const effB3 = (themeId === 'camp' || themeId === 'camp_th') ? 1 : b3;
        const scale = (effB3 !== 0 && totalW > availW) ? (availW / totalW) : 1;
        let cx = r.x;
        if (effB3 === 1) {
          cx = r.x + (availW - totalW * scale) / 2;
        } else if (effB3 === 2) {
          cx = r.x + availW - totalW * scale;
        } else {
          cx = r.x + (r.padX || 0);
        }
        for (const p of parts) {
          cx += p.gap * scale;
          let pY = (p.row.baseY && p.row.baseY > p.row.y && p.row.baseY < p.row.y + p.row.h + 40) ? p.row.baseY : drawY;
          if (isDashPillTheme && r.y === 150 && r.h === 70) pY += 7;
          ctx.font = rowFontSpec({ ...p.row, fsize: Math.max(10, Math.round(p.fs * scale)) }, font, fontTable);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, cx, pY);
          cx += p.w * scale;
        }
        ctx.restore();
        if (layers.box) drawRowBox(ctx, r);
        continue;
      }

      // Single standalone text row: positioned strictly by b3 (0=left at r.x, 1=center in [r.x, r.x+r.w], 2=right at r.x+r.w)
      const alHi = (r.align || 0) >> 8;
      ctx.save();
      ctx.font = rowFontSpec(r, font, fontTable);
      ctx.fillStyle = color;
      ctx.textBaseline = 'alphabetic';
      let drawX = r.x;
      if (isDashPillTheme && (r.text.includes('{tripa}') || r.text.includes('{tripb}'))) {
        ctx.textAlign = 'right';
        drawX = 258;
      } else if (isDashPillTheme && r.text === 'PSI' && (r.y === 616 || r.y === 666)) {
        ctx.textAlign = 'left';
        drawX = r.x;
      } else if (b3 === 0) {
        ctx.textAlign = 'left';
        drawX = r.x;
        // Only nudge right if previous standalone text on the same line would collide/touch (e.g. italic Bangers 11.3 + L)
        if (r.padX > 0 && lastLeftRow && lastLeftRow.y === r.y && lastLeftRow.right + 5 > drawX) {
          drawX = lastLeftRow.right + 5;
        }
        lastLeftRow = { y: r.y, right: drawX + ctx.measureText(str).width };
      } else if (b3 === 2) {
        ctx.textAlign = 'right';
        drawX = r.x + r.w;
      } else {
        ctx.textAlign = 'center';
        drawX = r.x + r.w / 2;
      }
      if (r.b2 === 2) {
        ctx.lineJoin = 'round';
        if (themeId === 'slope') {
          // Hollow outlined digits on Slope (matches p_slope_t.jpg)
          ctx.lineWidth = Math.max(4, Math.round(fs * 0.05));
          ctx.strokeStyle = color;
          ctx.fillStyle = '#04070c';
          ctx.strokeText(str, drawX, drawY);
          ctx.fillText(str, drawX, drawY);
        } else {
          // Outlined sticker-style text (camp speed, campfire/comic clock & MODE: white fill + dark border)
          ctx.lineWidth = Math.max(3, Math.round(fs * 0.09));
          ctx.strokeStyle = color;
          ctx.strokeText(str, drawX, drawY);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(str, drawX, drawY);
        }
      } else {
        ctx.fillText(str, drawX, drawY);
      }
      ctx.restore();
      if (layers.box) drawRowBox(ctx, r);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const cv = cvRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const m = mode;

      const fallbackBgUrl = `${ASSET_BASE}p/p_${themeId}_${m}.jpg`;
      const fallbackThumbUrl = `${ASSET_BASE}t/t_${themeId}.jpg`;
      const thBase = `${ASSET_BASE}th/${themeId}`;

      const hasBgPrefix = themeSpec && Array.isArray(themeSpec.pics) && themeSpec.pics.some((p) => p.startsWith('bg_'));
      const bgPre = hasBgPrefix ? 'bg_' : '';

      let baseUrl = null;
      let ovlUrl = null;
      if (screen === 'ride') {
        baseUrl = `${thBase}/${bgPre}ride_${layers.nb ? 'nb_' : ''}${m}.png`;
        ovlUrl = `${thBase}/ride_o${m}.png`;
      } else if (screen === 'stop') {
        baseUrl = `${thBase}/${bgPre}stop_${layers.nb ? 'nb_' : ''}${m}.png`;
        ovlUrl = `${thBase}/stop_o${m}.png`;
      } else if (screen === 'welc') {
        baseUrl = `${thBase}/${bgPre}welc_t.png`;
        ovlUrl = `${thBase}/welc_ot.png`;
      } else if (screen === 'sum') {
        baseUrl = `${thBase}/${bgPre}sum_t.png`;
      } else if (screen === 'day') {
        baseUrl = `${thBase}/${bgPre}day_t.png`;
      } else if (screen === 'pop') {
        baseUrl = `${thBase}/${bgPre}ride_${m}.png`;
        ovlUrl = `${thBase}/pop_a.png`;
      }

      const urls = [baseUrl, ovlUrl];
      if (themeSpec && screen === 'ride') {
        let needleIdx = 0;
        for (const r of themeSpec.rows) {
          if (r.kind === 'gauge') {
            const p = (m === 's' && r.picS) ? r.picS : r.picT;
            if (p) urls.push(`${thBase}/${p}`);
            if (r.picThr) urls.push(`${thBase}/${r.picThr}`);
          } else if (r.kind === 'anim') {
            const p = (m === 's' && r.picS) ? r.picS : r.picT;
            if (p) urls.push(`${thBase}/${p}`);
          } else if (r.kind === 'op_20') {
            const nFile = (themeId === 'bluedial' || themeId === 'web02')
              ? `n${needleIdx}_${m}.png`
              : 'needle_t.png';
            urls.push(`${thBase}/${nFile}`);
            needleIdx += 1;
          } else if (r.kind === 'op_3') {
            urls.push(`${thBase}/fuel_t.png`);
          }
        }
      }

      const fontTable = await loadFontTable();
      const neededFonts = new Set();
      if (font === 'auto' && themeSpec && Array.isArray(themeSpec.rows)) {
        for (const r of themeSpec.rows) {
          if (r.kind === 'text' && typeof r.fidx === 'number') {
            const name = fontTable[r.fidx & 0xff];
            if (name) neededFonts.add(name);
          }
        }
      }

      await Promise.all([
        ...urls.filter(Boolean).map(loadImg),
        ...[...neededFonts].map(ensureBikeFont),
      ]);
      if (cancelled) return;

      const cache = imgCacheRef.current;
      const usingFullLayers = Boolean(baseUrl && cache[baseUrl]);
      if (!usingFullLayers) {
        await Promise.all([loadImg(fallbackBgUrl), loadImg(fallbackThumbUrl)]);
        if (cancelled) return;
      }

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#04070c';
      ctx.fillRect(0, 0, W, H);

      if (userBg) {
        const s = Math.max(W / userBg.width, H / userBg.height);
        ctx.drawImage(userBg, (W - userBg.width * s) / 2, (H - userBg.height * s) / 2, userBg.width * s, userBg.height * s);
      }

      const bIm = usingFullLayers ? cache[baseUrl] : (cache[fallbackBgUrl] || cache[fallbackThumbUrl]);
      const oIm = usingFullLayers && ovlUrl ? cache[ovlUrl] : null;
      if (layers.base && bIm) ctx.drawImage(bIm, 0, 0, W, H);

      let drawnOvl = false;
      if (usingFullLayers && themeSpec && screen === 'ride') {
        let needleIdx = 0;
        for (const r of themeSpec.rows) {
          if (r.kind === 'anim' && layers.anim) {
            const p = (m === 's' && r.picS) ? r.picS : r.picT;
            const im = cache[`${thBase}/${p}`];
            if (im) {
              ctx.save();
              ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
              ctx.rotate(animAngle * (r.a ? -0.35 : 0.25));
              ctx.drawImage(im, -r.w / 2, -r.h / 2, r.w, r.h);
              ctx.restore();
            }
            if (layers.box) drawRowBox(ctx, r);
          } else if (r.kind === 'overlay') {
            if (layers.ovl && oIm) { ctx.drawImage(oIm, 0, 0, W, H); drawnOvl = true; }
          } else if (r.kind === 'op_3' && layers.gauge) {
            const fIm = cache[`${thBase}/fuel_t.png`];
            const pct = Math.max(0, Math.min(1, rawState.bar / 6));
            if (fIm && pct > 0.01) {
              const fillH = r.h * pct;
              const topY = r.y + r.h - fillH;
              ctx.save();
              ctx.beginPath();
              ctx.rect(r.x, topY, r.w, fillH);
              ctx.clip();
              ctx.drawImage(fIm, r.x, r.y, r.w, r.h);
              ctx.restore();
            }
          } else if (r.kind === 'op_20' && layers.gauge) {
            const nFile = (themeId === 'bluedial' || themeId === 'web02')
              ? `n${needleIdx}_${m}.png`
              : 'needle_t.png';
            needleIdx += 1;
            const nIm = cache[`${thBase}/${nFile}`];
            if (nIm) {
              let deg = 0;
              if (themeId === 'bluedial') {
                const pct = Math.max(0, Math.min(1, rawState.rpm / 8000));
                deg = -180 + pct * 270;
              } else if (themeId === 'web02') {
                const maxVal = r.b1 === 6 ? 180 : 9000;
                const val = r.b1 === 6 ? rawState.spd : rawState.rpm;
                const pct = Math.max(0, Math.min(1, val / maxVal));
                deg = -150 + pct * 300;
              } else if (themeId === 'rounddial') {
                // Non-linear scale: 0..3 compressed (-180..-145), 3..10 wide (-145..+90)
                const k = Math.max(0, Math.min(10, rawState.rpm / 1000));
                const stops = [[0, -180], [3, -145], [5, -85], [7, -10], [10, 90]];
                deg = 90;
                for (let s = 0; s < stops.length - 1; s++) {
                  const [k0, a0] = stops[s];
                  const [k1, a1] = stops[s + 1];
                  if (k <= k1) {
                    deg = a0 + ((k - k0) / (k1 - k0)) * (a1 - a0);
                    break;
                  }
                }
              } else {
                const maxVal = r.b1 === 6 ? 160 : 10000;
                const val = r.b1 === 6 ? rawState.spd : rawState.rpm;
                const pct = Math.max(0, Math.min(1, val / maxVal));
                deg = -135 + pct * 270;
              }
              const pivX = r.x + r.w / 2;
              const pivY = 360;
              ctx.save();
              ctx.translate(pivX, pivY);
              ctx.rotate((deg * Math.PI) / 180);
              ctx.drawImage(nIm, -r.w / 2, r.y - pivY, r.w, r.h);
              ctx.restore();
            }
          } else if (r.kind === 'gauge' && layers.gauge) {
            let pct = 0;
            if (r.g === 0) pct = rawState.rpm / 10000;
            else if (r.g === 1) pct = rawState.bar / 6;
            else if (r.g === 5) pct = (rawState.cool - 40) / 80;
            else if (r.g === 6) pct = rawState.spd / 160;
            const gp = (m === 's' && r.picS) ? r.picS : r.picT;
            drawGaugeWithWasm(
              ctx,
              cache[`${thBase}/${gp}`],
              r.picThr ? cache[`${thBase}/${r.picThr}`] : null,
              r,
              pct,
              `${themeId}/${gp}`
            );
            if (layers.box) drawRowBox(ctx, r);
          } else if (r.kind === 'op_4' && layers.text) {
            const isLeft = r.b1 === 0;
            const lit = blinkOn && ((isLeft && turnSignal === 'l') || (!isLeft && turnSignal === 'r'));
            ctx.save();
            ctx.fillStyle = lit ? '#22c55e' : 'rgba(180,205,235,0.28)';
            const { x: ax, y: ay, w: aw, h: ah } = r;
            const my = ay + ah / 2;
            ctx.beginPath();
            if (isLeft) {
              ctx.moveTo(ax + 6, my); ctx.lineTo(ax + 34, ay + 6); ctx.lineTo(ax + 34, ay + 16);
              ctx.lineTo(ax + aw - 6, ay + 16); ctx.lineTo(ax + aw - 6, ay + ah - 16);
              ctx.lineTo(ax + 34, ay + ah - 16); ctx.lineTo(ax + 34, ay + ah - 6);
            } else {
              ctx.moveTo(ax + aw - 6, my); ctx.lineTo(ax + aw - 34, ay + 6); ctx.lineTo(ax + aw - 34, ay + 16);
              ctx.lineTo(ax + 6, ay + 16); ctx.lineTo(ax + 6, ay + ah - 16);
              ctx.lineTo(ax + aw - 34, ay + ah - 16); ctx.lineTo(ax + aw - 34, ay + ah - 6);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
        if (layers.text) drawExactTextRows(ctx, themeSpec.rows, telemetry, m, fontTable);
      }

      if (usingFullLayers && !drawnOvl && layers.ovl && oIm) ctx.drawImage(oIm, 0, 0, W, H);

      if (usingFullLayers && screen === 'welc' && layers.text) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.font = `700 56px "${font}", "Noto Sans Thai", sans-serif`;
        ctx.fillText(telemetry.name, 640, 320);
        ctx.font = `600 28px "${font}", "Noto Sans Thai", sans-serif`;
        ctx.fillStyle = '#ffd21f';
        ctx.fillText(telemetry.tag, 640, 370);
        ctx.restore();
      } else if (usingFullLayers && screen === 'pop' && layers.text) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd21f';
        ctx.font = `700 44px "${font}", "Noto Sans Thai", sans-serif`;
        ctx.fillText(telemetry.battWarn ? 'CHECK CHARGING' : 'SYSTEM CHECK', 640, 320);
        ctx.font = `600 30px "${font}", "Noto Sans Thai", sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(`${telemetry.batt} V · ${telemetry.cool} °C · ${telemetry.range} km`, 640, 375);
        ctx.restore();
      }
      // Always show a subtle indicator arrow on themes without op_4 rows when turn signal is active
      if (turnSignal !== 'off' && screen === 'ride') {
        const hasOp4 = themeSpec && Array.isArray(themeSpec.rows) && themeSpec.rows.some((r) => r.kind === 'op_4');
        if (!hasOp4 && blinkOn) {
          ctx.save();
          ctx.fillStyle = '#22c55e';
          const isLeft = turnSignal === 'l';
          const ax = isLeft ? 48 : W - 110;
          const ay = 20;
          const my = ay + 24;
          ctx.beginPath();
          if (isLeft) {
            ctx.moveTo(ax, my); ctx.lineTo(ax + 26, ay); ctx.lineTo(ax + 26, ay + 12);
            ctx.lineTo(ax + 62, ay + 12); ctx.lineTo(ax + 62, ay + 36);
            ctx.lineTo(ax + 26, ay + 36); ctx.lineTo(ax + 26, ay + 48);
          } else {
            ctx.moveTo(ax + 62, my); ctx.lineTo(ax + 36, ay); ctx.lineTo(ax + 36, ay + 12);
            ctx.lineTo(ax, ay + 12); ctx.lineTo(ax, ay + 36);
            ctx.lineTo(ax + 36, ay + 36); ctx.lineTo(ax + 36, ay + 48);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // Simulated Turn-Signal Rear Camera Overlay (works on ALL themes, matches Zontes 368G rearcam: full / frame)
      if (camEnabled && turnSignal !== 'off' && (screen === 'ride' || screen === 'stop')) {
        const isFull = camView === 'full';
        const rx = isFull ? 0 : 280;
        const ry = isFull ? 0 : 88;
        const rw = isFull ? W : 720;
        const rh = isFull ? H : 460;
        ctx.save();
        // Rounded clip
        const rad = isFull ? 0 : 22;
        ctx.beginPath();
        ctx.moveTo(rx + rad, ry);
        ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, rad);
        ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, rad);
        ctx.arcTo(rx, ry + rh, rx, ry, rad);
        ctx.arcTo(rx, ry, rx + rw, ry, rad);
        ctx.closePath();
        ctx.save();
        ctx.clip();

        // Simulated dusk road rear camera feed
        const sky = ctx.createLinearGradient(rx, ry, rx, ry + rh);
        sky.addColorStop(0, '#0f223d');
        sky.addColorStop(0.42, '#1f3b5b');
        sky.addColorStop(0.43, '#2b323d');
        sky.addColorStop(1, '#14181f');
        ctx.fillStyle = sky;
        ctx.fillRect(rx, ry, rw, rh);

        // Moving road lane lines
        const hy = ry + rh * 0.43;
        const cx = rx + rw / 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = isFull ? 4 : 3;
        ctx.beginPath(); ctx.moveTo(cx - rw * 0.04, hy); ctx.lineTo(rx + rw * 0.08, ry + rh); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + rw * 0.04, hy); ctx.lineTo(rx + rw * 0.92, ry + rh); ctx.stroke();
        ctx.setLineDash([isFull ? 28 : 18, isFull ? 24 : 16]);
        ctx.strokeStyle = '#f78c14';
        ctx.beginPath(); ctx.moveTo(cx, hy); ctx.lineTo(cx, ry + rh); ctx.stroke();
        ctx.setLineDash([]);

        // Parking / blind-spot guide lines
        ctx.strokeStyle = 'rgba(0,144,247,0.85)';
        ctx.lineWidth = isFull ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(rx + rw * 0.22, ry + rh * 0.94);
        ctx.lineTo(rx + rw * 0.36, ry + rh * 0.62);
        ctx.lineTo(rx + rw * 0.64, ry + rh * 0.62);
        ctx.lineTo(rx + rw * 0.78, ry + rh * 0.94);
        ctx.stroke();

        // Top HUD bar inside camera view
        ctx.fillStyle = 'rgba(11,37,69,0.78)';
        ctx.fillRect(rx, ry, rw, 44);
        ctx.fillStyle = '#0090f7';
        ctx.beginPath();
        ctx.arc(rx + 24, ry + 22, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 17px "Noto Sans Thai", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`REAR CAM · ${isFull ? 'เต็มจอ (full)' : 'กรอบกลางจอ (frame)'}`, rx + 40, ry + 22);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f78c14';
        ctx.fillText(`ไฟเลี้ยว${turnSignal === 'l' ? 'ซ้าย ◄' : 'ขวา ►'}`, rx + rw - 18, ry + 22);

        // Speed badge bottom-left of camera
        ctx.fillStyle = 'rgba(11,37,69,0.82)';
        ctx.fillRect(rx + 16, ry + rh - 52, 132, 36);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = `700 18px "BarlowCondensed", sans-serif`;
        ctx.fillText(`${telemetry.spd} KM/H`, rx + 82, ry + rh - 34);

        ctx.restore();
        if (!isFull) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#0090f7';
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    draw();
    return () => { cancelled = true; };
  }, [wasm, themeSpec, themeId, mode, screen, font, telemetry, rawState, layers, userBg, animAngle, cvRef, turnSignal, camView, camEnabled, blinkOn]);

  return (
    <div className="tft-frame">
      <canvas ref={cvRef} width={W} height={H} />
    </div>
  );
}
