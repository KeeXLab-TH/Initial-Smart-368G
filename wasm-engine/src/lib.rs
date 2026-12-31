use wasm_bindgen::prelude::*;

/// 4x4 Bayer ordered dithering matrix matching zt_bg_export.js
const BAYER_4X4: [f32; 16] = [
    0.0, 8.0, 2.0, 10.0,
    12.0, 4.0, 14.0, 6.0,
    3.0, 11.0, 1.0, 9.0,
    15.0, 7.0, 13.0, 5.0,
];

/// Exact zt_theme.so gauge threshold masking:
/// `src_rgba` = full lit gauge sprite (e.g. rpm_t.png / rpm_s.png / fuel_t.png)
/// `thr_rgba` = grayscale threshold mask PNG (e.g. rpm_thr.png / fuel_thr.png)
/// `pct`      = 0.0 ..= 1.0
/// Returns RGBA pixels with only lit segments visible.
#[wasm_bindgen]
pub fn apply_threshold_mask(src_rgba: &[u8], thr_rgba: &[u8], pct: f32) -> Vec<u8> {
    let len = src_rgba.len().min(thr_rgba.len());
    let mut out = vec![0u8; len];
    let p = pct.clamp(0.0, 1.0);
    if p <= 0.004 {
        return out;
    }
    let cutoff = p * 255.0;
    let mut i = 0;
    while i + 3 < len {
        let sa = src_rgba[i + 3];
        if sa > 0 {
            let ta = thr_rgba[i + 3];
            let gray = if ta < 16 {
                255.0
            } else {
                (thr_rgba[i] as f32 + thr_rgba[i + 1] as f32 + thr_rgba[i + 2] as f32) / 3.0
            };
            if gray <= cutoff {
                out[i] = src_rgba[i];
                out[i + 1] = src_rgba[i + 1];
                out[i + 2] = src_rgba[i + 2];
                out[i + 3] = sa;
            }
        }
        i += 4;
    }
    out
}

/// Convert RGBA8888 canvas buffer -> RGB565 little-endian (no header)
/// with 4x4 Bayer ordered dithering (exact format required by Zontes 368G /bg endpoint: 1,843,200 bytes for 1280x720).
#[wasm_bindgen]
pub fn rgba_to_rgb565_dither(rgba: &[u8], width: u32, height: u32) -> Vec<u8> {
    let w = width as usize;
    let h = height as usize;
    let mut out = Vec::with_capacity(w * h * 2);
    for y in 0..h {
        for x in 0..w {
            let i = (y * w + x) * 4;
            if i + 2 >= rgba.len() {
                out.push(0);
                out.push(0);
                continue;
            }
            let t = BAYER_4X4[(y & 3) * 4 + (x & 3)] / 16.0 - 0.5;
            let r = ((rgba[i] as f32 / 255.0) * 31.0 + t).round().clamp(0.0, 31.0) as u16;
            let g = ((rgba[i + 1] as f32 / 255.0) * 63.0 + t).round().clamp(0.0, 63.0) as u16;
            let b = ((rgba[i + 2] as f32 / 255.0) * 31.0 + t).round().clamp(0.0, 31.0) as u16;
            let v: u16 = (r << 11) | (g << 5) | b;
            out.push((v & 0xFF) as u8);
            out.push((v >> 8) as u8);
        }
    }
    out
}

/// Exact p_ + z_ + l_ channel recoloring formula from Zontes 368G Web UI.
/// Channels: R = num, G = tx, B = di.
#[wasm_bindgen]
pub fn recolor_pict_layer(
    base_rgba: &[u8],
    z_rgba: &[u8],
    mask_rgba: &[u8],
    num_rgb: u32,
    tx_rgb: u32,
    di_rgb: u32,
    use_num: bool,
    use_tx: bool,
    use_di: bool,
) -> Vec<u8> {
    let n = (base_rgba.len() / 4)
        .min(z_rgba.len() / 4)
        .min(mask_rgba.len() / 4);
    let mut out = vec![0u8; n * 4];
    let colors: [(bool, [f32; 3]); 3] = [
        (use_num, [((num_rgb >> 16) & 0xFF) as f32, ((num_rgb >> 8) & 0xFF) as f32, (num_rgb & 0xFF) as f32]),
        (use_tx, [((tx_rgb >> 16) & 0xFF) as f32, ((tx_rgb >> 8) & 0xFF) as f32, (tx_rgb & 0xFF) as f32]),
        (use_di, [((di_rgb >> 16) & 0xFF) as f32, ((di_rgb >> 8) & 0xFF) as f32, (di_rgb & 0xFF) as f32]),
    ];

    for i in 0..n {
        let j = i * 4;
        let mut r = base_rgba[j] as f32;
        let mut g = base_rgba[j + 1] as f32;
        let mut b = base_rgba[j + 2] as f32;
        let ms = mask_rgba[j] as f32 + mask_rgba[j + 1] as f32 + mask_rgba[j + 2] as f32;
        if ms > 0.0 {
            let w_scale = ((ms / 255.0) * 8.0).min(1.0);
            for ch in 0..3 {
                if !colors[ch].0 {
                    continue;
                }
                let a = mask_rgba[j + ch] as f32;
                if a <= 0.0 {
                    continue;
                }
                let w = (a / ms) * w_scale;
                let af = a / 255.0;
                r += af * colors[ch].1[0] + w * (z_rgba[j] as f32 - base_rgba[j] as f32);
                g += af * colors[ch].1[1] + w * (z_rgba[j + 1] as f32 - base_rgba[j + 1] as f32);
                b += af * colors[ch].1[2] + w * (z_rgba[j + 2] as f32 - base_rgba[j + 2] as f32);
            }
        }
        out[j] = r.clamp(0.0, 255.0) as u8;
        out[j + 1] = g.clamp(0.0, 255.0) as u8;
        out[j + 2] = b.clamp(0.0, 255.0) as u8;
        out[j + 3] = 255;
    }
    out
}

/// Compute derived vehicle telemetry matching zt_theme.so rules, returned as JSON string.
#[wasm_bindgen]
pub fn compute_telemetry_json(
    spd: u32,
    rpm: u32,
    fuel_bars: u32,
    eco_kml: f32,
    cool_c: i32,
    amb_c: i32,
    batt_v: f32,
    tyf_psi: u32,
    tyr_psi: u32,
    ttf_c: i32,
    ttr_c: i32,
    is_sport: bool,
) -> String {
    let bars = fuel_bars.min(6) as f32;
    let fuel_l = (bars / 6.0) * 17.0;
    let fpct = ((bars / 6.0) * 100.0).round() as u32;
    let range_km = (fuel_l * eco_kml).round() as u32;
    let batt_warn = batt_v < 12.8 && rpm > 800;
    let bstat = if batt_warn { "NOT CHARGING" } else { "CHARGING OK" };
    let ty_warn = tyf_psi < 26 || tyr_psi < 28 || ttf_c > 75 || ttr_c > 75;
    let ty_ok = if ty_warn { "WARN" } else { "OK" };
    let ty_st = if ty_warn { "CHECK TYRES" } else { "TYRES OK" };
    let mode = if is_sport { "SPORT" } else { "TOUR" };
    let ecol = if eco_kml >= 25.0 { "ECONOMICAL" } else { "NORMAL" };
    let cool_warn = cool_c >= 102;

    format!(
        concat!(
            "{{",
            "\"spd\":\"{}\",\"spdlz\":\"{:03}\",",
            "\"rpm\":\"{}\",\"rpmk\":\"{:.1}\",",
            "\"fuel\":\"{:.1}\",\"fpct\":\"{}\",\"range\":\"{}\",",
            "\"eco\":\"{:.1}\",\"ECOL\":\"{}\",",
            "\"cool\":\"{}\",\"coolWarn\":{},\"amb\":\"{}\",",
            "\"batt\":\"{:.1}\",\"bstat\":\"{}\",\"battWarn\":{},",
            "\"tyf\":\"{}\",\"tyr\":\"{}\",\"ttf\":\"{}\",\"ttr\":\"{}\",",
            "\"TYOK\":\"{}\",\"TYST\":\"{}\",\"tyWarn\":{},",
            "\"MODE\":\"{}\",\"MODEW\":\"{} MODE\"",
            "}}"
        ),
        spd, spd,
        rpm, rpm as f32 / 1000.0,
        fuel_l, fpct, range_km,
        eco_kml, ecol,
        cool_c, cool_warn, amb_c,
        batt_v, bstat, batt_warn,
        tyf_psi, tyr_psi, ttf_c, ttr_c,
        ty_ok, ty_st, ty_warn,
        mode, mode
    )
}
