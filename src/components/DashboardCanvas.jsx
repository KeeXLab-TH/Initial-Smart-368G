import React, { useEffect, useRef } from 'react';

const W = 1280;
const H = 720;
const ASSET_BASE =
  typeof window !== 'undefined' && window.location.pathname.startsWith('/Initial-Zontes-SMART')
    ? '/Initial-Zontes-SMART/'
    : '/';

const FONT_FAMILIES = {
  BarlowCondensed: '"Barlow Condensed", "BarlowCondensed", "Noto Sans Thai", sans-serif',
  ChakraPetch: '"Chakra Petch", "ChakraPetch", "Noto Sans Thai", sans-serif',
  Rajdhani: '"Rajdhani", "Noto Sans Thai", sans-serif',
  Barlow: '"Barlow", "Noto Sans Thai", sans-serif',
  Exo2: '"Exo 2", "Exo2", "Noto Sans Thai", sans-serif',
  BebasNeue: '"Bebas Neue", "BebasNeue", "Noto Sans Thai", sans-serif',
  Kanit: '"Kanit", "Noto Sans Thai", sans-serif',
  IBMPlexSansThai: '"IBM Plex Sans Thai", "IBMPlexSansThai", "Noto Sans Thai", sans-serif',
};

function cssFont(fontId) {
  return FONT_FAMILIES[fontId] || `"${fontId}", "Noto Sans Thai", sans-serif`;
}

function isUnitText(t) {
  return t === 'km' || t === 'KM' || t === 'km/L' || t === 'KM/L' || t === 'L' || t === 'V' || t === 'h' || t === 'psi' || t === 'PSI' || t === '°C' || t === 'KM/H' || t === 'km/h' || t === 'RPM' || t === 'rpm';
}

function resolveTemplate(tpl, v) {
  if (!tpl) return '';
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (v[k] !== undefined ? v[k] : `{${k}}`));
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

  function drawExactTextRows(ctx, rows, v, m) {
    const ff = cssFont(font);
    const skip = {};
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.kind !== 'text' || !r.text || skip[i]) continue;

      if (r.text.indexOf('LIMIT ') === 0 && themeId === 'bighex') {
        ctx.save();
        const limStr = layers.limit ? `LIMIT ${v.lim}` : 'LIMIT --';
        const fs = Math.max(12, Math.min(r.fsize || 28, Math.round(r.h * 0.56)));
        ctx.font = `700 ${fs}px ${ff}`;
        ctx.fillStyle = (m === 's' && r.colS) ? r.colS : (r.colT || '#FFD21F');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(limStr, r.x + r.w * 0.69, r.baseY || (r.y + r.h * 0.78), Math.max(40, r.w * 0.44));
        ctx.restore();
        if (layers.box) drawRowBox(ctx, r);
        continue;
      }

      const color = (m === 's' && r.colS) ? r.colS : (r.colT || '#FFFFFF');
      const fs = Math.max(10, r.fsize || 24);
      const drawY = (r.baseY && r.baseY > r.y && r.baseY < r.y + r.h + 40) ? r.baseY : (r.y + r.h * 0.78);
      const str = resolveTemplate(r.text, v);

      // Top status bar in bighex / bigdial / bigtower (full-width y=0, w=1280)
      if (r.y === 0 && r.w === 1280) {
        ctx.save();
        ctx.font = `700 ${fs}px ${ff}`;
        ctx.fillStyle = color;
        ctx.textBaseline = 'alphabetic';
        if (r.text.indexOf('{amb}') >= 0) {
          ctx.textAlign = 'right';
          ctx.fillText(str, 540, drawY);
        } else if (r.text.indexOf('{batt}') >= 0) {
          ctx.textAlign = 'left';
          ctx.fillText(str, 756, drawY);
        } else {
          ctx.textAlign = 'center';
          ctx.fillText(str, 640, drawY);
        }
        ctx.restore();
        if (layers.box) drawRowBox(ctx, r);
        continue;
      }

      // bighex shared TOUR / LIMIT pill
      if (r.text === '{MODE}' && themeId === 'bighex') {
        ctx.save();
        ctx.font = `700 ${fs}px ${ff}`;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(str, r.x + r.w * 0.31, drawY);
        ctx.restore();
        if (layers.box) drawRowBox(ctx, r);
        continue;
      }

      // Inline chained runs: al=2 (left) or al=3 (centered) followed by one or more al=0 on same y & h
      const baseAlign = r.align & 3;
      if ((baseAlign === 2 || baseAlign === 3) && rows[i + 1] && rows[i + 1].kind === 'text' && rows[i + 1].align === 0 && rows[i + 1].y === r.y && rows[i + 1].h === r.h) {
        const parts = [{ row: r, text: str, fs, color, gap: 0 }];
        let k = i + 1;
        while (k < rows.length && rows[k].kind === 'text' && rows[k].align === 0 && rows[k].y === r.y && rows[k].h === r.h) {
          skip[k] = true;
          const nr = rows[k];
          parts.push({
            row: nr,
            text: resolveTemplate(nr.text, v),
            fs: Math.max(10, nr.fsize || 20),
            color: (m === 's' && nr.colS) ? nr.colS : (nr.colT || '#A0AAB8'),
            gap: nr.padX || 6,
          });
          k += 1;
        }
        ctx.save();
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        let totalW = 0;
        for (const p of parts) {
          ctx.font = `700 ${p.fs}px ${ff}`;
          p.w = ctx.measureText(p.text).width;
          totalW += p.w + p.gap;
        }
        const scale = totalW > r.w - 4 ? (r.w - 4) / totalW : 1;
        let cx = baseAlign === 3 ? r.x + (r.w - totalW * scale) / 2 : r.x + (r.padX || 0);
        // For dash* themes where al=2 + al=0 is centered inside card box (e.g. FUEL, VOLTAGE, ECONOMICAL)
        if (baseAlign === 2 && themeId !== 'bighex' && themeId !== 'bigdial' && themeId !== 'bigtower') {
          cx = r.x + Math.max(0, (r.w - totalW * scale) / 2);
        }
        for (const p of parts) {
          cx += p.gap * scale;
          const pY = (p.row.baseY && p.row.baseY > p.row.y && p.row.baseY < p.row.y + p.row.h + 40) ? p.row.baseY : drawY;
          ctx.font = `700 ${Math.max(10, Math.round(p.fs * scale))}px ${ff}`;
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, cx, pY);
          cx += p.w * scale;
        }
        ctx.restore();
        if (layers.box) drawRowBox(ctx, r);
        continue;
      }

      // Check if this al=1 row is part of a same-(y,w) multi-segment row (e.g. dashgreen / showneon where r.x is exact left)
      const prevRow = i > 0 ? rows[i - 1] : null;
      const nextRow = i + 1 < rows.length ? rows[i + 1] : null;
      const sharedLineWithNeighbor =
        baseAlign === 1 &&
        ((prevRow && prevRow.kind === 'text' && prevRow.y === r.y && prevRow.w === r.w && prevRow.x !== r.x) ||
         (nextRow && nextRow.kind === 'text' && nextRow.y === r.y && nextRow.w === r.w && nextRow.x !== r.x));

      ctx.save();
      ctx.font = `700 ${fs}px ${ff}`;
      ctx.fillStyle = color;
      ctx.textBaseline = 'alphabetic';
      let drawX = r.x + r.w / 2;
      let maxW = Math.max(20, r.w - 4);
      if (r.text === '{bstat}') {
        ctx.textAlign = 'right';
        ctx.fillStyle = v.battWarn ? '#EF4444' : color;
        drawX = r.x + r.w - 8;
      } else if (sharedLineWithNeighbor) {
        ctx.textAlign = 'left';
        drawX = r.x;
        maxW = nextRow && nextRow.y === r.y && nextRow.x > r.x ? Math.max(20, nextRow.x - r.x - 2) : Math.max(20, r.w);
      } else if (baseAlign === 0) {
        ctx.textAlign = 'right';
        drawX = r.x + r.w - (r.padX || 12);
      } else if (baseAlign === 2 || baseAlign === 3) {
        ctx.textAlign = 'left';
        drawX = r.x + (r.padX || 0);
      } else if (r.h <= 30 && r.w >= 200 && themeId === 'bighex') {
        ctx.textAlign = 'left';
        drawX = r.x;
      } else {
        ctx.textAlign = 'center';
        drawX = r.x + r.w / 2;
      }
      ctx.fillText(str, drawX, drawY, maxW);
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

      let baseUrl = null;
      let ovlUrl = null;
      if (screen === 'ride') {
        baseUrl = `${thBase}/ride_${layers.nb ? 'nb_' : ''}${m}.png`;
        ovlUrl = `${thBase}/ride_o${m}.png`;
      } else if (screen === 'stop') {
        baseUrl = `${thBase}/stop_${layers.nb ? 'nb_' : ''}${m}.png`;
        ovlUrl = `${thBase}/stop_o${m}.png`;
      } else if (screen === 'welc') {
        baseUrl = `${thBase}/welc_t.png`;
        ovlUrl = `${thBase}/welc_ot.png`;
      } else if (screen === 'sum') {
        baseUrl = `${thBase}/sum_t.png`;
      } else if (screen === 'day') {
        baseUrl = `${thBase}/day_t.png`;
      } else if (screen === 'pop') {
        baseUrl = `${thBase}/ride_${m}.png`;
        ovlUrl = `${thBase}/pop_a.png`;
      }

      const urls = [baseUrl, ovlUrl];
      if (themeSpec && screen === 'ride') {
        for (const r of themeSpec.rows) {
          if (r.kind === 'gauge') {
            const p = (m === 's' && r.picS) ? r.picS : r.picT;
            if (p) urls.push(`${thBase}/${p}`);
            if (r.picThr) urls.push(`${thBase}/${r.picThr}`);
          } else if (r.kind === 'anim') {
            const p = (m === 's' && r.picS) ? r.picS : r.picT;
            if (p) urls.push(`${thBase}/${p}`);
          }
        }
      }

      await Promise.all(urls.filter(Boolean).map(loadImg));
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
        if (layers.text) drawExactTextRows(ctx, themeSpec.rows, telemetry, m);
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
