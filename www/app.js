(function () {
  'use strict';

  const APP_VERSION = '1.2.0';
  const GITHUB_REPO = 'KeeXLab-TH/Initial-Smart-368G';
  const ALTSTORE_SOURCE_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/altstore-source.json`;
  const STORAGE_PROFILE = 'ztStudio.profile';
  const STORAGE_LOGS = 'ztStudio.logs';
  const W = 1280;
  const H = 720;
  const RAW_BYTES = W * H * 2;
  const STORAGE_URL = 'ztStudio.baseUrl';
  const STORAGE_LANG = 'ztStudio.lang';
  const STORAGE_PRESETS = 'ztStudio.presets';
  const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  const I18N = {
    th: {
      subtitle: 'Initial Automation LAB',
      connTitle: 'เชื่อมต่อกับรถ',
      connDesc: 'เชื่อมต่อ Wi-Fi ของรถ แล้วกดทดสอบการเชื่อมต่อเพื่อดึงสถานะธีม สี และแจ้งเตือนเซนเซอร์',
      bikeEndpoint: 'ที่อยู่ IP ของรถ',
      baseUrlLabel: 'Base URL',
      btnConnect: 'เชื่อมต่อ / ดึงสถานะ',
      btnDemo: 'โหลดข้อมูลตัวอย่าง',
      corsHint: 'หมายเหตุ: หากเปิดไฟล์จากคอมโดยตรง (file://) เบราว์เซอร์อาจบล็อกคำขอข้ามโดเมน (CORS) แต่ยังสามารถ Export ไฟล์ .raw / colors.txt ไปใช้งานได้ปกติ',
      statusSummary: 'สถานะรถปัจจุบัน',
      refresh: 'รีเฟรช',
      stTheme: 'ธีมปัจจุบัน',
      stBikeId: 'รหัสรถ',
      stPkg: 'แพ็กเกจ',
      stSet: 'ชุดที่ลง',
      hzLabel: 'สลับตำแหน่งความเร็ว ↔ ระยะทาง (Horizon)',
      hzOff: 'ปัจจุบัน: ความเร็วอยู่ซ้าย',
      hzOn: 'ปัจจุบัน: ระยะทางอยู่ซ้าย',
      faultTitle: 'แจ้งเตือนเซนเซอร์ (Diagnostics)',
      updateTitle: 'อัปเดตแอป (Auto Update)',
      checkUpdate: 'ตรวจสอบอัปเดต',
      rawStateTitle: 'ข้อมูลดิบจาก /state',
      copy: 'คัดลอก',
      bgTitle: 'Background Studio',
      bgDesc: 'แต่งรูปพื้นหลังจอ 1280×720 พร้อม Safe Zone, ฟิลเตอร์สี, ข้อความ, RGB565 Dithering และส่งตรงเข้ารถ',
      dropTitle: 'ลากรูปมาวางที่นี่ หรือกดเลือกรูป',
      dropSub: 'รองรับ JPG, PNG, WebP · ส่งออก 1280×720 RGB565 (1.8 MB)',
      chooseImg: 'เลือกรูป',
      safeZone: 'Safe Zone',
      dither: 'Dither 565',
      compare: 'ต้นฉบับ',
      reset: 'รีเซ็ต',
      sendBgTitle: 'ส่งออก / ส่งเข้ารถ',
      targetTheme: 'ธีมเป้าหมาย',
      targetMode: 'โหมด',
      sendToBike: 'ส่งรูปเข้ารถ',
      dlRaw: 'ดาวน์โหลด .raw',
      dlPng: 'ดาวน์โหลด .png',
      delBg: 'ลบรูปบนรถ',
      transformTitle: 'จัดองค์ประกอบ',
      zoom: 'ซูม',
      panX: 'เลื่อนซ้าย–ขวา',
      panY: 'เลื่อนขึ้น–ลง',
      rotate: 'หมุนภาพ',
      flipH: 'กลับซ้าย-ขวา',
      flipV: 'กลับบน-ล่าง',
      toneTitle: 'แสงและโทนสี',
      dim: 'ความมืดทับภาพ',
      brightness: 'ความสว่าง',
      contrast: 'คอนทราสต์',
      saturate: 'ความสดสี',
      blur: 'เบลอพื้นหลัง',
      overlayTitle: 'ข้อความ / ป้ายชื่อ',
      textContent: 'ข้อความบนภาพ',
      textColor: 'สีข้อความ',
      textSize: 'ขนาด',
      colorsTitle: 'Color & Preset Manager',
      colorsDesc: 'จำลองหน้าปัด แต่งสีแยกโหมด TOUR / SPORT เช็กค่าคอนทราสต์เพื่อความปลอดภัย และบันทึก Preset ไว้สลับได้ตลอด',
      resetThemeColors: 'คืนสีเริ่มต้น',
      applyColors: 'ส่งสีเข้ารถ',
      quickPalettes: 'ชุดสีแนะนำ (Quick Palettes)',
      mainColors: 'สีหลัก',
      cellColors: 'สีแยกตามค่า (สำหรับธีมรูปภาพ)',
      presetsTitle: 'คลัง Preset ในเครื่อง',
      savePreset: 'บันทึก Preset',
      themesTitle: 'รายการธีม',
      themesDesc: 'ค้นหา กรองตามประเภท และสั่งสลับธีมไปยังรถได้ทันที (จอจะเปลี่ยนเมื่อรถจอดนิ่ง)',
      navConnect: 'เชื่อมต่อ',
      navBg: 'พื้นหลัง',
      navColors: 'แต่งสี',
      navThemes: 'ธีม',
      connOnline: 'เชื่อมต่อรถแล้ว',
      connDemo: 'โหมดตัวอย่าง (Demo)',
      connOffline: 'ยังไม่ได้เชื่อมต่อ',
      noFaults: 'ไม่พบแจ้งเตือนเซนเซอร์ผิดปกติ'
    },
    en: {
      subtitle: 'Initial Automation LAB',
      connTitle: 'Connect to Bike',
      connDesc: 'Join the bike Wi-Fi and connect to read the active theme, colors, and sensor diagnostics.',
      bikeEndpoint: 'Bike IP Address',
      baseUrlLabel: 'Base URL',
      btnConnect: 'Connect / Read State',
      btnDemo: 'Load Demo Data',
      corsHint: 'Note: Opening via file:// may trigger browser CORS blocks against 192.168.3.1. Exporting .raw and colors.txt always works offline.',
      statusSummary: 'Current Bike Status',
      refresh: 'Refresh',
      stTheme: 'Active Theme',
      stBikeId: 'Bike ID',
      stPkg: 'Package',
      stSet: 'Installed Set',
      hzLabel: 'Swap Speed ↔ Range (Horizon)',
      hzOff: 'Current: Speed on the left',
      hzOn: 'Current: Range on the left',
      faultTitle: 'Sensor Diagnostics',
      updateTitle: 'App Updates (Auto Update)',
      checkUpdate: 'Check for Updates',
      rawStateTitle: 'Raw /state Response',
      copy: 'Copy',
      bgTitle: 'Background Studio',
      bgDesc: 'Design 1280×720 backgrounds with Safe Zone guides, color filters, text overlays, RGB565 dithering, and direct upload.',
      dropTitle: 'Drop an image here or click Choose Image',
      dropSub: 'JPG, PNG, WebP · Exports 1280×720 RGB565 (1.8 MB)',
      chooseImg: 'Choose Image',
      safeZone: 'Safe Zone',
      dither: 'Dither 565',
      compare: 'Original',
      reset: 'Reset',
      sendBgTitle: 'Export / Upload to Bike',
      targetTheme: 'Target Theme',
      targetMode: 'Mode',
      sendToBike: 'Upload to Bike',
      dlRaw: 'Download .raw',
      dlPng: 'Download .png',
      delBg: 'Delete on Bike',
      transformTitle: 'Transform',
      zoom: 'Zoom',
      panX: 'Move Left–Right',
      panY: 'Move Up–Down',
      rotate: 'Rotate',
      flipH: 'Flip H',
      flipV: 'Flip V',
      toneTitle: 'Light & Color',
      dim: 'Overlay Darkness',
      brightness: 'Brightness',
      contrast: 'Contrast',
      saturate: 'Saturation',
      blur: 'Background Blur',
      overlayTitle: 'Text Overlay',
      textContent: 'Text',
      textColor: 'Text Color',
      textSize: 'Size',
      colorsTitle: 'Color & Preset Manager',
      colorsDesc: 'Preview colors on a mockup cluster, check contrast for riding readability, and manage saved presets.',
      resetThemeColors: 'Reset Theme',
      applyColors: 'Apply to Bike',
      quickPalettes: 'Quick Palettes',
      mainColors: 'Main Colors',
      cellColors: 'Per-Value Colors (Picture Themes)',
      presetsTitle: 'Local Preset Library',
      savePreset: 'Save Preset',
      themesTitle: 'Theme List',
      themesDesc: 'Search, filter, and switch themes on the bike (updates when stopped).',
      navConnect: 'Connect',
      navBg: 'Background',
      navColors: 'Colors',
      navThemes: 'Themes',
      connOnline: 'Connected to Bike',
      connDemo: 'Demo Mode',
      connOffline: 'Not Connected',
      noFaults: 'No sensor faults reported'
    }
  };

  const FAULT_LABELS = {
    tyre_front_pressure: { th: 'เซนเซอร์ยางหน้า — ไม่มีสัญญาณลมยาง', en: 'Front tyre sensor — no pressure signal' },
    tyre_front_temp: { th: 'เซนเซอร์ยางหน้า — ไม่มีสัญญาณอุณหภูมิ', en: 'Front tyre sensor — no temperature signal' },
    tyre_rear_pressure: { th: 'เซนเซอร์ยางหลัง — ไม่มีสัญญาณลมยาง', en: 'Rear tyre sensor — no pressure signal' },
    tyre_rear_temp: { th: 'เซนเซอร์ยางหลัง — ไม่มีสัญญาณอุณหภูมิ', en: 'Rear tyre sensor — no temperature signal' },
    coolant: { th: 'อุณหภูมิหม้อน้ำ — ไม่มีค่าส่งมา', en: 'Coolant temp — no reading' },
    air_temp: { th: 'อุณหภูมิอากาศ (A/T) — ไม่มีค่าส่งมา', en: 'Air temp (A/T) — no reading' },
    charging: { th: 'ระบบชาร์จ — ไฟแบตต่ำกว่า 12.8 V ตอนเครื่องติด', en: 'Charging — battery below 12.8 V while running' },
    battery_reading: { th: 'ค่าไฟแบต — อ่านค่าไม่ได้', en: 'Battery voltage — cannot read' },
    fuel_level: { th: 'ระดับน้ำมัน — ไม่มีสัญญาณจากลูกลอย', en: 'Fuel level — no float signal' }
  };

  const THEMES = [
    { id: 'a2', name: 'A2', sub: 'Digital', cat: 'code' },
    { id: 'arc', name: 'Arc HUD', sub: 'Ring', cat: 'code' },
    { id: 'retro', name: 'Retro LCD', sub: 'Retro', cat: 'code' },
    { id: 'formula', name: 'Formula', sub: 'Racing', cat: 'code' },
    { id: 'arcnav', name: 'Arc Nav', sub: 'Navigation', cat: 'code' },
    { id: 'orbit', name: 'Orbit', sub: 'Dotted Ring', cat: 'code' },
    { id: 'tunnel', name: 'Tunnel', sub: 'Light Tunnel', cat: 'code' },
    { id: 'wings', name: 'Wings', sub: 'Wings', cat: 'code' },
    { id: 'stair', name: 'Stair', sub: 'Stair', cat: 'code' },
    { id: 'slope', name: 'Slope', sub: 'Slope', cat: 'pict' },
    { id: 'corner', name: 'Corner', sub: 'Corner', cat: 'pict' },
    { id: 'horizon', name: 'Horizon', sub: 'Horizon', cat: 'pict' },
    { id: 'carbon', name: 'Carbon Pro', sub: 'Carbon', cat: 'pict' },
    { id: 'aurora', name: 'Aurora', sub: 'Northern Lights', cat: 'pict' },
    { id: 'circuit', name: 'Circuit', sub: 'Circuit', cat: 'pict' },
    { id: 'hyper', name: 'Hyperdrive', sub: 'Hyperdrive', cat: 'pict' },
    { id: 'inknoir', name: 'Inkcat Noir', sub: 'Neon Cat', cat: 'pict' },
    { id: 'nocturne', name: 'Nocturne Neon', sub: 'Neon City', cat: 'pict' },
    { id: 'dashred', name: 'Data Dash Red', sub: 'Data Dash', cat: 'dash' },
    { id: 'dashblue', name: 'Data Dash Blue', sub: 'Data Dash', cat: 'dash' },
    { id: 'dashgreen', name: 'Data Dash Green', sub: 'Data Dash', cat: 'dash' },
    { id: 'dashmin', name: 'Data Dash Minimal', sub: 'Data Dash', cat: 'dash' },
    { id: 'nobgred', name: 'Data Dash Red Clear', sub: 'Clear BG', cat: 'dash' },
    { id: 'nobgblue', name: 'Data Dash Blue Clear', sub: 'Clear BG', cat: 'dash' },
    { id: 'dashnobg', name: 'Minimal Clear', sub: 'Clear BG', cat: 'dash' },
    { id: 'bigdial', name: 'Big Dial', sub: 'Large Gauge', cat: 'pict' },
    { id: 'bighex', name: 'Big Hexagon', sub: 'Large Hex', cat: 'pict' },
    { id: 'split', name: 'Split Nav', sub: 'Split Navigation', cat: 'pict' },
    { id: 'rounddial', name: 'Round Dial', sub: 'Classic Dial', cat: 'pict' },
    { id: 'bluedial', name: 'WEB THEME 01', sub: 'Blue Dial', cat: 'web' },
    { id: 'web02', name: 'WEB THEME 02', sub: 'Twin Dial', cat: 'web' }
  ];

  const MAIN_KEYS = [
    { key: 'bg', th: 'พื้นหลัง', en: 'Background', def: '#0A0E17' },
    { key: 'acc', th: 'สีเน้น', en: 'Accent', def: '#3B82F6' },
    { key: 'num', th: 'เลขความเร็ว', en: 'Speed Digits', def: '#F8FAFC' },
    { key: 'tx', th: 'ตัวอักษร/ค่า', en: 'Values / Text', def: '#E2E8F0' },
    { key: 'di', th: 'ป้าย/หน่วย', en: 'Labels / Units', def: '#94A3B8' },
    { key: 'hl', th: 'ไฮไลต์', en: 'Highlight', def: '#FACC15' },
    { key: 'ca', th: 'พื้นการ์ด', en: 'Card BG', def: '#131A27' },
    { key: 'ba', th: 'แถบล่าง', en: 'Bottom Bar', def: '#0F1522' },
    { key: 'li', th: 'เส้นขอบ', en: 'Border Line', def: '#263248' },
    { key: 'of', th: 'ขีดที่ดับ', en: 'Unlit Ticks', def: '#2A3447' },
    { key: 'cy', th: 'สีรอง (ฟ้า)', en: 'Cyan Info', def: '#22D3EE' },
    { key: 'ok', th: 'สถานะปกติ', en: 'Normal OK', def: '#22C55E' }
  ];

  const CELL_KEYS = [
    { key: 'c_spd', th: 'ความเร็ว', en: 'Speed', def: '#F8FAFC' },
    { key: 'c_rpm', th: 'รอบเครื่อง', en: 'RPM', def: '#38BDF8' },
    { key: 'c_batt', th: 'แรงดันไฟ', en: 'Battery', def: '#22C55E' },
    { key: 'c_cool', th: 'อุณหภูมิน้ำ', en: 'Coolant', def: '#60A5FA' },
    { key: 'c_fuel', th: 'น้ำมัน/ระยะ', en: 'Fuel / Range', def: '#FACC15' },
    { key: 'c_tyre', th: 'ลม/อุณหภูมิยาง', en: 'Tyre Info', def: '#E2E8F0' },
    { key: 'c_trip', th: 'ทริป/ไมล์', en: 'Trip / ODO', def: '#CBD5E1' },
    { key: 'c_clock', th: 'นาฬิกา', en: 'Clock', def: '#F1F5F9' },
    { key: 'c_eco', th: 'ประหยัดน้ำมัน', en: 'Economy', def: '#34D399' }
  ];

  const QUICK_PALETTES = [
    { name: 'Cyber Blue', colors: { bg: '#070C17', acc: '#3B82F6', num: '#F8FAFC', tx: '#DCE7F7', di: '#7FA3CC', hl: '#38BDF8', ca: '#10192B', ba: '#0C1424', li: '#1E3152', of: '#1D2940', cy: '#22D3EE', ok: '#22C55E' } },
    { name: 'Racing Red', colors: { bg: '#0B090B', acc: '#EF4444', num: '#FFFFFF', tx: '#F3E8EA', di: '#B4949B', hl: '#F97316', ca: '#171114', ba: '#120D10', li: '#3A2328', of: '#2B1D20', cy: '#FB7185', ok: '#22C55E' } },
    { name: 'Emerald Night', colors: { bg: '#060E0C', acc: '#10B981', num: '#ECFDF5', tx: '#D1FAE5', di: '#6EE7B7', hl: '#FBBF24', ca: '#0D1C18', ba: '#0A1512', li: '#1D3B32', of: '#1A2E28', cy: '#2DD4BF', ok: '#34D399' } },
    { name: 'Day Contrast', colors: { bg: '#000000', acc: '#FACC15', num: '#FFFFFF', tx: '#FFFFFF', di: '#D4D4D8', hl: '#FDE047', ca: '#121214', ba: '#0B0B0D', li: '#3F3F46', of: '#27272A', cy: '#38BDF8', ok: '#4ADE80' } },
    { name: 'Stealth Mono', colors: { bg: '#09090B', acc: '#E4E4E7', num: '#FAFAFA', tx: '#D4D4D8', di: '#8E8E98', hl: '#A1A1AA', ca: '#141418', ba: '#101014', li: '#2C2C34', of: '#232329', cy: '#CBD5E1', ok: '#22C55E' } }
  ];

  const state = {
    lang: localStorage.getItem(STORAGE_LANG) || 'th',
    baseUrl: localStorage.getItem(STORAGE_URL) || 'http://192.168.3.1:8080',
    mode: 'offline', // 'offline' | 'online' | 'demo'
    rawState: '',
    bike: {
      theme: 'a2',
      id: '',
      pkg: '',
      setName: '',
      hz: false,
      faults: []
    },
    customColors: {}, // { 'a2.acc': '3B82F6' }
    colorMode: 'tour',
    colorTheme: 'a2',
    bgMode: 'tour',
    bgTheme: 'a2',
    themeFilter: 'all',
    themeQuery: '',
    bgImage: null,
    showSafeZone: true,
    showDither: true,
    showOriginal: false,
    flipH: false,
    flipV: false,
    bgOverlay: 'none',
    profile: loadJson(STORAGE_PROFILE, { rider: '', model: '368G', plate: '', odo: 0, serviceInterval: 1000 }),
    logs: loadJson(STORAGE_LOGS, { fuel: [], service: [], trips: [] }),
    hud: { watchId: null, timer: null, startTs: 0, maxSpeed: 0, tripKm: 0, lastPos: null, speedLimit: 120 },
    presets: loadPresets()
  };

  function loadJson(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || 'null');
      return v && typeof v === 'object' ? { ...fallback, ...v } : fallback;
    } catch { return fallback; }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  const $ = (id) => document.getElementById(id);

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.th[key] || key;
  }

  let toastTimer = null;
  function toast(msg, kind = '') {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast show ' + kind;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
  }

  function cleanBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '') || 'http://192.168.3.1:8080';
  }

  function loadPresets() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_PRESETS) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function savePresets() {
    try {
      localStorage.setItem(STORAGE_PRESETS, JSON.stringify(state.presets));
    } catch {}
  }

  // ---- i18n
  function applyLang() {
    document.documentElement.lang = state.lang;
    $('langSelect').value = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    updateConnUI();
    renderDiagnostics();
    renderSwatches();
    renderThemeGrid();
  }

  // ---- Navigation
  function switchTab(tab) {
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'colors') renderDashboardMockup();
    if (tab === 'bg') renderBackground();
  }

  // ---- Connection & Bike API
  function updateConnUI() {
    const badge = $('connBadge');
    const txt = $('connText');
    if (state.mode === 'online') {
      badge.className = 'conn-pill on';
      txt.textContent = t('connOnline');
    } else if (state.mode === 'demo') {
      badge.className = 'conn-pill demo';
      txt.textContent = t('connDemo');
    } else {
      badge.className = 'conn-pill off';
      txt.textContent = t('connOffline');
    }
    $('stTheme').textContent = state.bike.theme || '—';
    $('stBikeId').textContent = state.bike.id || '—';
    $('stPkg').textContent = state.bike.pkg || '—';
    $('stSet').textContent = state.bike.setName || '—';
    $('hzToggle').setAttribute('aria-checked', state.bike.hz ? 'true' : 'false');
    $('hzDesc').textContent = state.bike.hz ? t('hzOn') : t('hzOff');

    // Home & Garage mirrors
    $('greetTitle').textContent = state.profile.rider ? `สวัสดี, ${state.profile.rider}!` : 'สวัสดี!';
    $('activeModelBadge').textContent = state.profile.model || '368G';
    $('heroModelName').textContent = state.profile.model || '368G';
    $('heroPlateChip').textContent = state.profile.plate || 'ZONTES';
    $('heroOdoText').textContent = `ODO: ${state.profile.odo ? Number(state.profile.odo).toLocaleString() : '—'} กม. · เช็กระยะถัดไป ${Number(state.profile.serviceInterval || 1000).toLocaleString()} กม.`;
    $('nextServiceTag').textContent = `${Number(state.profile.serviceInterval || 1000).toLocaleString()} กม.`;
    const faults = state.bike.faults || [];
    $('wlHeat').classList.toggle('on', faults.includes('coolant'));
    $('wlFuel').classList.toggle('on', faults.includes('fuel_level'));
    $('wlTyre').classList.toggle('on', faults.some((f) => f.includes('tyre')));
    $('wlBatt').classList.toggle('on', faults.includes('charging') || faults.includes('battery_reading'));
  }

  function parseBikeState(text) {
    state.rawState = text;
    $('rawStateBox').value = text;
    const faults = [];
    text.split('\n').forEach((line) => {
      const idx = line.indexOf('=');
      if (idx < 1) return;
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k === 'theme' && v) state.bike.theme = v;
      else if (k === 'id' && v) state.bike.id = v;
      else if (k === 'pkg' && v) state.bike.pkg = v;
      else if (k === 'hz') state.bike.hz = v === '1';
      else if (k === 'fault' && v) faults.push(v);
      else if (/^[a-z0-9]{2,16}\.S?(c_[a-z]{2,5}|[a-z]{2,3})$/.test(k) && /^[0-9A-Fa-f]{6}$/.test(v)) {
        state.customColors[k] = v.toUpperCase();
      }
    });
    state.bike.faults = faults;
    if (THEMES.some((th) => th.id === state.bike.theme)) {
      state.colorTheme = state.bike.theme;
      state.bgTheme = state.bike.theme;
      $('colorThemeSelect').value = state.colorTheme;
      $('bgThemeSelect').value = state.bgTheme;
    }
    $('lastSyncTag').textContent = new Date().toLocaleTimeString();
    updateConnUI();
    renderDiagnostics();
    renderSwatches();
    renderDashboardMockup();
    renderThemeGrid();
  }

  async function fetchBikeState() {
    state.baseUrl = cleanBaseUrl($('baseUrlInput').value);
    localStorage.setItem(STORAGE_URL, state.baseUrl);
    $('baseUrlInput').value = state.baseUrl;
    $('btnConnect').disabled = true;
    try {
      const res = await fetch(state.baseUrl + '/state', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      state.mode = 'online';
      parseBikeState(text);

      try {
        const setRes = await fetch(state.baseUrl + '/f/zt_set.txt', { cache: 'no-store' });
        if (setRes.ok) state.bike.setName = (await setRes.text()).trim();
      } catch {}

      updateConnUI();
      toast('เชื่อมต่อกับรถสำเร็จ', 'ok');
    } catch (err) {
      state.mode = 'offline';
      updateConnUI();
      toast('เชื่อมต่อไม่ได้: ตรวจ Wi-Fi รถหรือ CORS (' + (err.message || 'error') + ')', 'bad');
    } finally {
      $('btnConnect').disabled = false;
    }
  }

  function loadDemoData() {
    state.mode = 'demo';
    state.bike.setName = '02';
    const sample = [
      'theme=a2',
      'id=ZT-DEMO-0368',
      'pkg=PREMIUM',
      'lic=unlocked',
      'hz=0',
      'a2.acc=3B82F6',
      'a2.num=F8FAFC',
      'a2.Sacc=EF4444',
      'a2.Snum=FFFFFF',
      'fault=tyre_rear_pressure'
    ].join('\n');
    parseBikeState(sample);
    $('tyreFront').textContent = '32.0 PSI';
    $('tyreRear').textContent = '36.2 PSI';
    $('bikeBatt').textContent = '14.2 V';
    $('bikeCool').textContent = '84 °C';
    toast('โหลดข้อมูลตัวอย่างเรียบร้อย', 'ok');
  }

  function renderDiagnostics() {
    const list = $('faultList');
    const tag = $('faultCountTag');
    const faults = state.bike.faults || [];
    if (!faults.length) {
      tag.className = 'tag ok';
      tag.textContent = state.lang === 'th' ? 'ปกติ' : 'OK';
      list.innerHTML = '<div class="fault-item ok">✓ ' + t('noFaults') + '</div>';
      return;
    }
    tag.className = 'tag bad';
    tag.textContent = faults.length + (state.lang === 'th' ? ' รายการ' : ' issue(s)');
    list.innerHTML = '';
    faults.forEach((f) => {
      const div = document.createElement('div');
      div.className = 'fault-item';
      const label = (FAULT_LABELS[f] && FAULT_LABELS[f][state.lang]) || f;
      div.textContent = '⚠ ' + label;
      list.appendChild(div);
    });
  }

  async function postText(path, body) {
    const url = cleanBaseUrl($('baseUrlInput').value) + path;
    const res = await fetch(url, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/octet-stream' }
    });
    const text = await res.text();
    if (!res.ok) throw new Error(text || ('HTTP ' + res.status));
    return text;
  }

  function uploadBinaryWithProgress(path, data, onProgress) {
    const url = cleanBaseUrl($('baseUrlInput').value) + path;
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.responseText);
        else reject(new Error(xhr.responseText || ('HTTP ' + xhr.status)));
      };
      xhr.onerror = () => reject(new Error('Network / CORS error'));
      xhr.send(data);
    });
  }

  // ---- Background Studio (1280x720 RGB565)
  const bgOffscreen = document.createElement('canvas');
  bgOffscreen.width = W;
  bgOffscreen.height = H;

  function getBgControls() {
    return {
      zoom: Number($('ctrlZoom').value) / 100,
      panX: Number($('ctrlPanX').value) / 100,
      panY: Number($('ctrlPanY').value) / 100,
      rotate: Number($('ctrlRotate').value),
      dim: Number($('ctrlDim').value) / 100,
      brightness: Number($('ctrlBright').value),
      contrast: Number($('ctrlContrast').value),
      saturate: Number($('ctrlSaturate').value),
      blur: Number($('ctrlBlur').value),
      text: $('ctrlText').value.trim(),
      textColor: $('ctrlTextColor').value,
      textSize: Number($('ctrlTextSize').value),
      textX: Number($('ctrlTextX').value) / 100,
      textY: Number($('ctrlTextY').value) / 100
    };
  }

  function updateBgReadouts(c) {
    $('valZoom').textContent = Math.round(c.zoom * 100) + '%';
    $('valPanX').textContent = Math.round(c.panX * 100) + '%';
    $('valPanY').textContent = Math.round(c.panY * 100) + '%';
    $('valRotate').textContent = c.rotate + '°';
    $('valDim').textContent = Math.round(c.dim * 100) + '%';
    $('valBright').textContent = c.brightness + '%';
    $('valContrast').textContent = c.contrast + '%';
    $('valSaturate').textContent = c.saturate + '%';
    $('valBlur').textContent = c.blur + ' px';
  }

  function renderCleanBgToOffscreen() {
    const g = bgOffscreen.getContext('2d');
    const c = getBgControls();
    updateBgReadouts(c);

    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);

    if (state.bgImage) {
      const img = state.bgImage;
      const baseScale = Math.max(W / img.width, H / img.height);
      const scale = state.showOriginal ? baseScale : baseScale * c.zoom;
      const dw = img.width * scale;
      const dh = img.height * scale;

      if (!state.showOriginal) {
        g.filter = `brightness(${c.brightness}%) contrast(${c.contrast}%) saturate(${c.saturate}%) blur(${c.blur}px)`;
      } else {
        g.filter = 'none';
      }

      const cx = state.showOriginal ? W / 2 : (W - dw) * c.panX + dw / 2;
      const cy = state.showOriginal ? H / 2 : (H - dh) * c.panY + dh / 2;

      g.translate(cx, cy);
      if (!state.showOriginal) {
        g.rotate((c.rotate * Math.PI) / 180);
        g.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
      }
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      g.restore();

      if (!state.showOriginal && c.dim > 0) {
        g.fillStyle = `rgba(0,0,0,${c.dim})`;
        g.fillRect(0, 0, W, H);
      }

      if (!state.showOriginal && state.bgOverlay !== 'none') {
        drawBgOverlayPack(g, state.bgOverlay);
      }

      if (!state.showOriginal && c.text) {
        g.save();
        g.font = `700 ${c.textSize}px system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.shadowColor = 'rgba(0,0,0,0.75)';
        g.shadowBlur = 14;
        g.fillStyle = c.textColor;
        g.fillText(c.text, W * c.textX, H * c.textY);
        g.restore();
      }
    } else {
      g.restore();
    }
  }

  function drawBgOverlayPack(g, kind) {
    g.save();
    if (kind === 'blue-arc') {
      const top = g.createRadialGradient(W / 2, 0, 80, W / 2, 0, 760);
      top.addColorStop(0, 'rgba(0, 136, 245, 0.42)');
      top.addColorStop(1, 'transparent');
      g.fillStyle = top;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      g.lineWidth = 6;
      g.strokeRect(14, 14, W - 28, H - 28);
    } else if (kind === 'amber-edge') {
      const side = g.createLinearGradient(0, 0, W, 0);
      side.addColorStop(0, 'rgba(249, 140, 18, 0.48)');
      side.addColorStop(0.18, 'transparent');
      side.addColorStop(0.82, 'transparent');
      side.addColorStop(1, 'rgba(249, 140, 18, 0.48)');
      g.fillStyle = side;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(251, 146, 60, 0.75)';
      g.lineWidth = 5;
      g.strokeRect(12, 12, W - 24, H - 24);
    } else if (kind === 'sport-frame') {
      g.fillStyle = 'rgba(239, 68, 68, 0.85)';
      g.fillRect(0, 0, W, 10);
      g.fillStyle = 'rgba(59, 130, 246, 0.85)';
      g.fillRect(0, H - 10, W, 10);
      g.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      g.lineWidth = 3;
      g.strokeRect(20, 20, W - 40, H - 40);
    } else if (kind === 'vignette') {
      const v = g.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 760);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.72)');
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
    }
    g.restore();
  }

  function applyDitherPreview(ctx) {
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const threshold = BAYER_4X4[(y & 3) * 4 + (x & 3)] / 16 - 0.5;
        const r = Math.min(31, Math.max(0, Math.round((d[i] / 255) * 31 + threshold)));
        const g = Math.min(63, Math.max(0, Math.round((d[i + 1] / 255) * 63 + threshold)));
        const b = Math.min(31, Math.max(0, Math.round((d[i + 2] / 255) * 31 + threshold)));
        d[i] = Math.round((r / 31) * 255);
        d[i + 1] = Math.round((g / 63) * 255);
        d[i + 2] = Math.round((b / 31) * 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  function drawSafeZoneOverlay(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);

    // Top status bar zone
    ctx.fillRect(24, 16, W - 48, 66);
    ctx.strokeRect(24, 16, W - 48, 66);

    // Main center speed/RPM zone
    ctx.fillRect(360, 175, 560, 320);
    ctx.strokeRect(360, 175, 560, 320);

    // Bottom info cards zone
    ctx.fillRect(24, 595, W - 48, 106);
    ctx.strokeRect(24, 595, W - 48, 106);

    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.font = '600 18px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STATUS / INDICATORS ZONE', W / 2, 55);
    ctx.fillText('SPEED / RPM / MAIN GAUGE ZONE', W / 2, 340);
    ctx.fillText('FUEL / TEMP / TYRE / TRIP CARDS', W / 2, 654);
    ctx.restore();
  }

  function renderBackground() {
    const canvas = $('bgCanvas');
    const ctx = canvas.getContext('2d');
    $('bgEmpty').classList.toggle('hidden', !!state.bgImage);

    renderCleanBgToOffscreen();
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bgOffscreen, 0, 0);

    if (state.bgImage && state.showDither && !state.showOriginal) {
      applyDitherPreview(ctx);
    }
    if (state.showSafeZone) {
      drawSafeZoneOverlay(ctx);
    }
  }

  function exportRGB565Bytes() {
    renderCleanBgToOffscreen();
    const px = bgOffscreen.getContext('2d').getImageData(0, 0, W, H).data;
    const out = new Uint8Array(RAW_BYTES);
    let o = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const threshold = state.showDither ? (BAYER_4X4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) : 0;
        const r = Math.min(31, Math.max(0, Math.round((px[i] / 255) * 31 + threshold)));
        const g = Math.min(63, Math.max(0, Math.round((px[i + 1] / 255) * 63 + threshold)));
        const b = Math.min(31, Math.max(0, Math.round((px[i + 2] / 255) * 31 + threshold)));
        const v = (r << 11) | (g << 5) | b;
        out[o++] = v & 0xff;
        out[o++] = v >> 8;
      }
    }
    return out;
  }

  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 800);
  }

  async function handleBgFile(file) {
    if (!file) return;
    try {
      state.bgImage = await createImageBitmap(file);
      state.showOriginal = false;
      $('btnBeforeAfter').classList.remove('active');
      renderBackground();
      toast('โหลดรูปเรียบร้อย: ' + file.name, 'ok');
    } catch {
      toast('เปิดไฟล์รูปนี้ไม่ได้', 'bad');
    }
  }

  function resetBgControls() {
    $('ctrlZoom').value = 100;
    $('ctrlPanX').value = 50;
    $('ctrlPanY').value = 50;
    $('ctrlRotate').value = 0;
    $('ctrlDim').value = 35;
    $('ctrlBright').value = 100;
    $('ctrlContrast').value = 100;
    $('ctrlSaturate').value = 100;
    $('ctrlBlur').value = 0;
    $('ctrlText').value = '';
    $('ctrlTextColor').value = '#f8fafc';
    $('ctrlTextSize').value = 36;
    $('ctrlTextX').value = 50;
    $('ctrlTextY').value = 88;
    state.flipH = false;
    state.flipV = false;
    renderBackground();
  }

  // ---- Color & Preset Manager
  function colorKey(theme, mode, key) {
    return theme + '.' + (mode === 'sport' ? 'S' : '') + key;
  }

  function getColorHex(key) {
    const full = colorKey(state.colorTheme, state.colorMode, key);
    if (state.customColors[full]) return '#' + state.customColors[full];
    const main = MAIN_KEYS.find((k) => k.key === key);
    if (main) {
      if (state.colorMode === 'sport' && key === 'acc') return '#EF4444';
      return main.def;
    }
    const cell = CELL_KEYS.find((k) => k.key === key);
    return cell ? cell.def : '#FFFFFF';
  }

  function relLuminance(hex) {
    const clean = hex.replace('#', '');
    const rgb = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16) / 255);
    const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function contrastRatio(hexA, hexB) {
    const l1 = relLuminance(hexA);
    const l2 = relLuminance(hexB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function renderPalettes() {
    const row = $('paletteRow');
    row.innerHTML = '';
    QUICK_PALETTES.forEach((pal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.innerHTML = `<span class="palette-dots">
        <i style="background:${pal.colors.bg}"></i>
        <i style="background:${pal.colors.acc}"></i>
        <i style="background:${pal.colors.num}"></i>
        <i style="background:${pal.colors.hl}"></i>
      </span>${pal.name}`;
      btn.onclick = () => {
        Object.entries(pal.colors).forEach(([k, v]) => {
          state.customColors[colorKey(state.colorTheme, state.colorMode, k)] = v.replace('#', '').toUpperCase();
        });
        renderSwatches();
        renderDashboardMockup();
        toast('ใช้ชุดสี ' + pal.name, 'ok');
      };
      row.appendChild(btn);
    });
  }

  function renderSwatchList(containerId, list) {
    const container = $(containerId);
    container.innerHTML = '';
    list.forEach((item) => {
      const full = colorKey(state.colorTheme, state.colorMode, item.key);
      const val = getColorHex(item.key);
      const label = document.createElement('label');
      label.className = 'swatch-item' + (state.customColors[full] ? ' changed' : '');
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.value = val;
      const meta = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = state.lang === 'th' ? item.th : item.en;
      const small = document.createElement('small');
      small.textContent = val.toUpperCase();
      meta.appendChild(strong);
      meta.appendChild(small);
      label.appendChild(inp);
      label.appendChild(meta);

      inp.oninput = () => {
        const hex = inp.value.slice(1).toUpperCase();
        state.customColors[full] = hex;
        label.classList.add('changed');
        small.textContent = '#' + hex;
        renderDashboardMockup();
      };
      container.appendChild(label);
    });
  }

  function renderSwatches() {
    renderSwatchList('mainSwatchGrid', MAIN_KEYS);
    renderSwatchList('cellSwatchGrid', CELL_KEYS);
  }

  function renderDashboardMockup() {
    const cv = $('dashCanvas');
    const g = cv.getContext('2d');
    const bg = getColorHex('bg');
    const acc = getColorHex('acc');
    const num = getColorHex('num');
    const tx = getColorHex('tx');
    const di = getColorHex('di');
    const hl = getColorHex('hl');
    const ca = getColorHex('ca');
    const ba = getColorHex('ba');
    const li = getColorHex('li');
    const of = getColorHex('of');
    const cy = getColorHex('cy');
    const ok = getColorHex('ok');

    // Contrast check
    const ratio = contrastRatio(num, bg);
    $('contrastBadge').textContent = `Contrast: ${ratio.toFixed(1)}:1`;
    const status = $('contrastStatus');
    if (ratio >= 7) {
      status.className = 'tag ok';
      status.textContent = state.lang === 'th' ? 'อ่านง่ายมาก (AAA)' : 'Excellent (AAA)';
    } else if (ratio >= 4.5) {
      status.className = 'tag ok';
      status.textContent = state.lang === 'th' ? 'อ่านง่าย (AA)' : 'Good (AA)';
    } else {
      status.className = 'tag warn';
      status.textContent = state.lang === 'th' ? 'คอนทราสต์ต่ำ ระวังมองยาก' : 'Low contrast';
    }

    // Background
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Subtle glow
    const rad = g.createRadialGradient(W / 2, 330, 80, W / 2, 330, 480);
    rad.addColorStop(0, acc + '33');
    rad.addColorStop(1, 'transparent');
    g.fillStyle = rad;
    g.fillRect(0, 0, W, H);

    // Top bar
    g.fillStyle = ba;
    g.fillRect(0, 0, W, 68);
    g.strokeStyle = li;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 68);
    g.lineTo(W, 68);
    g.stroke();

    // Mode pill
    g.fillStyle = acc;
    roundRect(g, 36, 16, 130, 36, 18);
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.font = '700 20px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(state.colorMode.toUpperCase(), 101, 35);

    // Top indicators
    g.fillStyle = ok;
    g.font = '700 20px ui-monospace, monospace';
    g.textAlign = 'left';
    g.fillText('● ABS   ● TCS', 196, 35);

    g.fillStyle = tx;
    g.textAlign = 'right';
    g.fillText('23:05   28°C', W - 36, 35);

    // RPM arc segments
    const cx = W / 2;
    const cyPos = 360;
    const totalTicks = 28;
    const activeTicks = state.colorMode === 'sport' ? 20 : 14;
    for (let i = 0; i < totalTicks; i++) {
      const a = Math.PI * 0.8 + (i / (totalTicks - 1)) * Math.PI * 1.4;
      const r1 = 235;
      const r2 = 262;
      g.strokeStyle = i < activeTicks ? (i >= 22 ? '#EF4444' : i >= 17 ? hl : acc) : of;
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r1, cyPos + Math.sin(a) * r1);
      g.lineTo(cx + Math.cos(a) * r2, cyPos + Math.sin(a) * r2);
      g.stroke();
    }

    // Center Speed
    g.fillStyle = num;
    g.font = '800 168px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(state.colorMode === 'sport' ? '124' : '86', cx, 350);

    g.fillStyle = di;
    g.font = '600 28px ui-monospace, monospace';
    g.fillText('KM/H', cx, 452);

    g.fillStyle = cy;
    g.font = '700 22px ui-monospace, monospace';
    g.fillText(state.colorMode === 'sport' ? '6.8 x1000 RPM' : '4.6 x1000 RPM', cx, 240);

    // Side cards
    drawMockCard(g, 36, 170, 270, 140, ca, li, di, tx, 'COOLANT', '86 °C', hl);
    drawMockCard(g, 36, 336, 270, 140, ca, li, di, tx, 'BATTERY', '14.2 V', ok);
    drawMockCard(g, W - 306, 170, 270, 140, ca, li, di, tx, 'FRONT TYRE', '32 PSI', cy);
    drawMockCard(g, W - 306, 336, 270, 140, ca, li, di, tx, 'REAR TYRE', '36 PSI', cy);

    // Bottom bar
    g.fillStyle = ba;
    g.fillRect(0, H - 108, W, 108);
    g.strokeStyle = li;
    g.beginPath();
    g.moveTo(0, H - 108);
    g.lineTo(W, H - 108);
    g.stroke();

    const bottomItems = [
      ['FUEL', '68% · 215 km', hl],
      ['AVG', '27.4 km/L', ok],
      ['TRIP A', '128.4 km', tx],
      ['ODO', '4,820 km', tx]
    ];
    bottomItems.forEach((it, idx) => {
      const bx = 64 + idx * 305;
      g.fillStyle = di;
      g.font = '600 18px ui-monospace, monospace';
      g.textAlign = 'left';
      g.fillText(it[0], bx, H - 72);
      g.fillStyle = it[2];
      g.font = '700 30px ui-monospace, monospace';
      g.fillText(it[1], bx, H - 36);
    });
  }

  function drawMockCard(g, x, y, w, h, ca, li, di, tx, label, value, accentColor) {
    g.fillStyle = ca;
    roundRect(g, x, y, w, h, 18);
    g.fill();
    g.strokeStyle = li;
    g.lineWidth = 2;
    g.stroke();

    g.fillStyle = accentColor;
    roundRect(g, x + 20, y + 24, 6, h - 48, 3);
    g.fill();

    g.fillStyle = di;
    g.font = '600 19px ui-monospace, monospace';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(label, x + 42, y + 28);

    g.fillStyle = tx;
    g.font = '700 42px ui-monospace, monospace';
    g.fillText(value, x + 42, y + 66);
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function buildColorsText() {
    const lines = Object.keys(state.customColors)
      .sort()
      .map((k) => `${k}=${state.customColors[k]}`);
    return lines.length ? lines.join('\n') + '\n' : '\n';
  }

  function renderPresetList() {
    const list = $('presetList');
    list.innerHTML = '';
    if (!state.presets.length) {
      list.innerHTML = '<p class="hint">ยังไม่มี Preset ที่บันทึกไว้ ลองแต่งสีแล้วกด "บันทึก Preset"</p>';
      return;
    }
    state.presets.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'preset-row';
      const left = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = p.name;
      const small = document.createElement('small');
      small.textContent = `${Object.keys(p.colors || {}).length} keys · ${p.updatedAt || ''}`;
      left.appendChild(strong);
      left.appendChild(small);

      const right = document.createElement('div');
      right.className = 'row-actions tight';
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn ghost small';
      loadBtn.textContent = 'โหลด';
      loadBtn.onclick = () => {
        state.customColors = { ...state.customColors, ...(p.colors || {}) };
        renderSwatches();
        renderDashboardMockup();
        toast('โหลด Preset: ' + p.name, 'ok');
      };
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn danger small';
      delBtn.textContent = 'ลบ';
      delBtn.onclick = () => {
        state.presets.splice(idx, 1);
        savePresets();
        renderPresetList();
      };
      right.appendChild(loadBtn);
      right.appendChild(delBtn);

      row.appendChild(left);
      row.appendChild(right);
      list.appendChild(row);
    });
  }

  // ---- Themes
  const THEME_FILTERS = [
    ['all', 'All'],
    ['code', 'Drawn'],
    ['pict', 'Picture'],
    ['dash', 'Data Dash'],
    ['web', 'WEB']
  ];

  function populateThemeSelects() {
    [$('bgThemeSelect'), $('colorThemeSelect')].forEach((sel) => {
      sel.innerHTML = '';
      THEMES.forEach((th) => {
        const opt = document.createElement('option');
        opt.value = th.id;
        opt.textContent = `${th.name} (${th.id})`;
        sel.appendChild(opt);
      });
    });
    $('bgThemeSelect').value = state.bgTheme;
    $('colorThemeSelect').value = state.colorTheme;
  }

  function renderThemeFilters() {
    const row = $('themeFilterRow');
    row.innerHTML = '';
    THEME_FILTERS.forEach(([id, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (state.themeFilter === id ? ' on' : '');
      btn.textContent = label;
      btn.onclick = () => {
        state.themeFilter = id;
        renderThemeFilters();
        renderThemeGrid();
      };
      row.appendChild(btn);
    });
  }

  function renderThemeGrid() {
    const grid = $('themeGrid');
    grid.innerHTML = '';
    const q = state.themeQuery.trim().toLowerCase();
    const filtered = THEMES.filter((th) => {
      if (state.themeFilter !== 'all' && th.cat !== state.themeFilter) return false;
      if (q && !(th.name + ' ' + th.sub + ' ' + th.id).toLowerCase().includes(q)) return false;
      return true;
    });
    if (!filtered.length) {
      grid.innerHTML = '<p class="hint">ไม่พบธีมที่ค้นหา</p>';
      return;
    }
    filtered.forEach((th) => {
      const card = document.createElement('div');
      const isActive = state.bike.theme === th.id;
      card.className = 'theme-card' + (isActive ? ' active' : '');
      card.innerHTML = `<div>
        <strong>${th.name}</strong>
        <small>${th.sub}</small>
        <span class="id-tag">${th.id}</span>
      </div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn small ' + (isActive ? 'ghost' : 'primary');
      btn.textContent = isActive ? (state.lang === 'th' ? 'ใช้อยู่' : 'Active') : (state.lang === 'th' ? 'ใช้ธีมนี้' : 'Use Theme');
      btn.onclick = async () => {
        try {
          if (state.mode === 'online') {
            await postText('/set?theme=' + encodeURIComponent(th.id), '\n');
          }
          state.bike.theme = th.id;
          state.colorTheme = th.id;
          state.bgTheme = th.id;
          $('colorThemeSelect').value = th.id;
          $('bgThemeSelect').value = th.id;
          updateConnUI();
          renderThemeGrid();
          toast(
            state.mode === 'online'
              ? `เปลี่ยนเป็นธีม ${th.name} แล้ว (จอเปลี่ยนเมื่อรถจอดนิ่ง)`
              : `เลือกธีม ${th.name} ในโหมดพรีวิวแล้ว`,
            'ok'
          );
        } catch (err) {
          toast('ส่งไม่สำเร็จ: ' + err.message, 'bad');
        }
      };
      card.appendChild(btn);
      grid.appendChild(card);
    });
  }

  // ---- Wire events
  function init() {
    $('baseUrlInput').value = state.baseUrl;
    $('appVersionTag').textContent = 'v' + APP_VERSION;
    $('bikeModelSelect').value = state.profile.model || '368G';
    $('bikePlateInput').value = state.profile.plate || '';
    $('odoInput').value = state.profile.odo || '';
    $('serviceIntervalSelect').value = String(state.profile.serviceInterval || 1000);
    populateThemeSelects();
    renderThemeFilters();
    renderThemeGrid();
    renderPalettes();
    renderPresetList();
    renderGarageLogs();
    applyLang();
    renderBackground();
    renderDashboardMockup();
    setTimeout(() => checkForUpdates(true), 1200);

    // Navigation
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.onclick = () => switchTab(b.dataset.tab);
    });
    document.querySelectorAll('[data-tab-jump]').forEach((b) => {
      b.onclick = () => switchTab(b.dataset.tabJump);
    });

    // Language
    $('langSelect').onchange = (e) => {
      state.lang = e.target.value;
      localStorage.setItem(STORAGE_LANG, state.lang);
      applyLang();
    };

    // Connect actions
    $('btnConnect').onclick = fetchBikeState;
    $('btnQuickRefresh').onclick = fetchBikeState;
    $('btnDemoMode').onclick = loadDemoData;
    $('btnCopyState').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('rawStateBox').value || '');
        toast('คัดลอกแล้ว', 'ok');
      } catch {
        toast('คัดลอกไม่สำเร็จ', 'bad');
      }
    };
    $('hzToggle').onclick = async () => {
      const next = !state.bike.hz;
      try {
        if (state.mode === 'online') {
          await postText('/set?hzswap=' + (next ? 'on' : 'off'), '\n');
        }
        state.bike.hz = next;
        updateConnUI();
        toast(next ? 'สลับเป็นระยะทางอยู่ซ้าย' : 'สลับเป็นความเร็วอยู่ซ้าย', 'ok');
      } catch (err) {
        toast('ส่งไม่สำเร็จ: ' + err.message, 'bad');
      }
    };

    // Background Studio controls
    $('bgFileInput').onchange = (e) => handleBgFile(e.target.files[0]);
    const dz = $('dropZone');
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      handleBgFile(f);
    });

    ['ctrlZoom', 'ctrlPanX', 'ctrlPanY', 'ctrlRotate', 'ctrlDim', 'ctrlBright', 'ctrlContrast', 'ctrlSaturate', 'ctrlBlur', 'ctrlText', 'ctrlTextColor', 'ctrlTextSize', 'ctrlTextX', 'ctrlTextY']
      .forEach((id) => {
        $(id).addEventListener('input', renderBackground);
      });

    $('btnFlipH').onclick = () => { state.flipH = !state.flipH; renderBackground(); };
    $('btnFlipV').onclick = () => { state.flipV = !state.flipV; renderBackground(); };
    $('btnRot90').onclick = () => {
      let r = Number($('ctrlRotate').value) + 90;
      if (r > 180) r -= 360;
      $('ctrlRotate').value = r;
      renderBackground();
    };
    $('btnSafeZone').onclick = () => {
      state.showSafeZone = !state.showSafeZone;
      $('btnSafeZone').classList.toggle('active', state.showSafeZone);
      renderBackground();
    };
    $('btnDitherPreview').onclick = () => {
      state.showDither = !state.showDither;
      $('btnDitherPreview').classList.toggle('active', state.showDither);
      renderBackground();
    };
    $('btnBeforeAfter').onclick = () => {
      state.showOriginal = !state.showOriginal;
      $('btnBeforeAfter').classList.toggle('active', state.showOriginal);
      renderBackground();
    };
    $('btnResetBg').onclick = resetBgControls;

    $('bgThemeSelect').onchange = (e) => { state.bgTheme = e.target.value; };
    $('bgModeSeg').onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      state.bgMode = btn.dataset.mode;
      $('bgModeSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
    };

    $('btnDownloadRaw').onclick = () => {
      if (!state.bgImage) return toast('กรุณาเลือกรูปก่อน', 'bad');
      const raw = exportRGB565Bytes();
      downloadBlob(new Blob([raw], { type: 'application/octet-stream' }), `bg_${state.bgTheme}_${state.bgMode}.raw`);
      toast('ดาวน์โหลดไฟล์ .raw (1,843,200 bytes) แล้ว', 'ok');
    };

    $('btnDownloadPng').onclick = () => {
      if (!state.bgImage) return toast('กรุณาเลือกรูปก่อน', 'bad');
      renderCleanBgToOffscreen();
      bgOffscreen.toBlob((blob) => {
        if (blob) downloadBlob(blob, `bg_${state.bgTheme}_${state.bgMode}.png`);
      }, 'image/png');
      toast('ดาวน์โหลดภาพพรีวิว .png แล้ว', 'ok');
    };

    $('btnUploadBg').onclick = async () => {
      if (!state.bgImage) return toast('กรุณาเลือกรูปก่อน', 'bad');
      const raw = exportRGB565Bytes();
      const wrap = $('bgProgressWrap');
      const fill = $('bgProgressFill');
      const pct = $('bgProgressPct');
      const label = $('bgProgressLabel');
      wrap.hidden = false;
      fill.style.width = '0%';
      pct.textContent = '0%';
      label.textContent = `กำลังส่ง /bg?m=${state.bgMode}&t=${state.bgTheme}`;
      $('btnUploadBg').disabled = true;

      try {
        await uploadBinaryWithProgress(`/bg?m=${encodeURIComponent(state.bgMode)}&t=${encodeURIComponent(state.bgTheme)}`, raw, (p) => {
          fill.style.width = p + '%';
          pct.textContent = p + '%';
        });
        toast('ส่งรูปพื้นหลังเข้ารถสำเร็จ', 'ok');
      } catch (err) {
        toast('ส่งรูปไม่สำเร็จ: ' + err.message, 'bad');
      } finally {
        $('btnUploadBg').disabled = false;
        setTimeout(() => { wrap.hidden = true; }, 1200);
      }
    };

    $('btnDeleteBg').onclick = async () => {
      if (!confirm(`ลบรูปพื้นหลัง (${state.bgTheme} / ${state.bgMode.toUpperCase()}) บนรถ?`)) return;
      try {
        await postText(`/bg?m=${encodeURIComponent(state.bgMode)}&t=${encodeURIComponent(state.bgTheme)}&del=1`, '\n');
        toast('ลบรูปบนรถแล้ว', 'ok');
      } catch (err) {
        toast('ลบไม่สำเร็จ: ' + err.message, 'bad');
      }
    };

    // Colors & Presets
    $('colorModeSeg').onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      state.colorMode = btn.dataset.mode;
      $('colorModeSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
      renderSwatches();
      renderDashboardMockup();
    };
    $('colorThemeSelect').onchange = (e) => {
      state.colorTheme = e.target.value;
      renderSwatches();
      renderDashboardMockup();
    };
    $('btnResetColors').onclick = () => {
      const prefix = state.colorTheme + '.';
      Object.keys(state.customColors).forEach((k) => {
        if (k.startsWith(prefix)) delete state.customColors[k];
      });
      renderSwatches();
      renderDashboardMockup();
      toast('คืนสีเริ่มต้นของธีมนี้แล้ว', 'ok');
    };
    $('btnApplyColors').onclick = async () => {
      try {
        await postText('/colors', buildColorsText());
        toast('ส่งชุดสีเข้ารถสำเร็จ', 'ok');
      } catch (err) {
        toast('ส่งสีไม่สำเร็จ: ' + err.message, 'bad');
      }
    };
    $('btnSavePreset').onclick = () => {
      const name = $('presetNameInput').value.trim();
      if (!name) return toast('กรุณาตั้งชื่อ Preset', 'bad');
      const prefix = state.colorTheme + '.';
      const colors = {};
      Object.keys(state.customColors).forEach((k) => {
        if (k.startsWith(prefix)) colors[k] = state.customColors[k];
      });
      if (!Object.keys(colors).length) return toast('ยังไม่ได้ปรับสีของธีมนี้', 'bad');
      state.presets.unshift({
        name,
        theme: state.colorTheme,
        colors,
        updatedAt: new Date().toLocaleString()
      });
      savePresets();
      $('presetNameInput').value = '';
      renderPresetList();
      toast('บันทึก Preset เรียบร้อย', 'ok');
    };
    $('btnExportJson').onclick = () => {
      const data = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), presets: state.presets, customColors: state.customColors }, null, 2);
      downloadBlob(new Blob([data], { type: 'application/json' }), 'zt368g_presets.json');
      toast('Export JSON เรียบร้อย', 'ok');
    };
    $('importJsonInput').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (Array.isArray(parsed.presets)) {
          state.presets = [...parsed.presets, ...state.presets];
          savePresets();
          renderPresetList();
        }
        if (parsed.customColors && typeof parsed.customColors === 'object') {
          state.customColors = { ...state.customColors, ...parsed.customColors };
          renderSwatches();
          renderDashboardMockup();
        }
        toast('Import JSON สำเร็จ', 'ok');
      } catch {
        toast('ไฟล์ JSON ไม่ถูกต้อง', 'bad');
      } finally {
        e.target.value = '';
      }
    };
    $('btnExportTxt').onclick = () => {
      downloadBlob(new Blob([buildColorsText()], { type: 'text/plain' }), 'colors.txt');
      toast('Export colors.txt เรียบร้อย', 'ok');
    };

    // Theme Search
    $('themeSearch').oninput = (e) => {
      state.themeQuery = e.target.value;
      renderThemeGrid();
    };

    // v1.2.0 Home, Profile, Garage, HUD & Overlay handlers
    $('btnHomeConnect').onclick = fetchBikeState;
    $('btnHomeDemo').onclick = loadDemoData;
    $('btnEditRider').onclick = () => {
      const name = prompt('ใส่ชื่อผู้ขี่ของคุณ:', state.profile.rider || '');
      if (name === null) return;
      state.profile.rider = name.trim();
      saveJson(STORAGE_PROFILE, state.profile);
      updateConnUI();
    };
    $('btnSaveProfile').onclick = () => {
      state.profile.model = $('bikeModelSelect').value;
      state.profile.plate = $('bikePlateInput').value.trim();
      saveJson(STORAGE_PROFILE, state.profile);
      updateConnUI();
      toast('บันทึกโปรไฟล์รถแล้ว', 'ok');
    };
    $('btnSaveOdo').onclick = () => {
      state.profile.odo = Number($('odoInput').value) || 0;
      state.profile.serviceInterval = Number($('serviceIntervalSelect').value) || 1000;
      saveJson(STORAGE_PROFILE, state.profile);
      updateConnUI();
      toast('บันทึกเลขไมล์แล้ว', 'ok');
    };
    $('garageSubSeg').onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const sub = btn.dataset.sub;
      $('garageSubSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
      document.querySelectorAll('.garage-sub').forEach((el) => el.classList.toggle('active', el.id === 'garage-' + sub));
    };
    $('btnFuelQuick').onclick = () => {
      state.logs.fuel.unshift({ date: new Date().toLocaleString(), odo: state.profile.odo || 0 });
      saveJson(STORAGE_LOGS, state.logs);
      renderGarageLogs();
      toast('บันทึกการเติมน้ำมันแล้ว', 'ok');
    };
    $('btnAddService').onclick = () => {
      const title = $('svcTitleInput').value.trim();
      if (!title) return toast('กรุณาใส่ชื่อรายการ', 'bad');
      const cost = Number($('svcCostInput').value) || 0;
      state.logs.service.unshift({ title, cost, odo: state.profile.odo || 0, date: new Date().toLocaleDateString() });
      saveJson(STORAGE_LOGS, state.logs);
      $('svcTitleInput').value = '';
      $('svcCostInput').value = '';
      renderGarageLogs();
      toast('บันทึกรายการดูแลรถแล้ว', 'ok');
    };
    $('btnClearTrips').onclick = () => {
      if (!confirm('ล้างประวัติทริปทั้งหมด?')) return;
      state.logs.trips = [];
      saveJson(STORAGE_LOGS, state.logs);
      renderGarageLogs();
    };
    $('overlayPackRow').onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      state.bgOverlay = btn.dataset.ovl;
      $('overlayPackRow').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
      renderBackground();
    };
    $('ctrlSpeedLimit').oninput = (e) => {
      state.hud.speedLimit = Number(e.target.value);
      $('valSpeedLimit').textContent = state.hud.speedLimit + ' km/h';
      $('hudLimitVal').textContent = String(state.hud.speedLimit);
    };
    $('btnStartHud').onclick = startHudTrip;
    $('btnStopHud').onclick = stopHudTrip;

    // Update checker
    $('btnCheckUpdate').onclick = () => checkForUpdates(false);
    $('btnCopyAltSource').onclick = async () => {
      try {
        await navigator.clipboard.writeText(ALTSTORE_SOURCE_URL);
        toast('คัดลอกลิงก์ AltStore Source แล้ว', 'ok');
      } catch {
        toast(ALTSTORE_SOURCE_URL, '');
      }
    };
    $('btnCopyReleaseUrl').onclick = async () => {
      const href = $('updateDownloadLink').href;
      try {
        await navigator.clipboard.writeText(href);
        toast('คัดลอกลิงก์ดาวน์โหลด .ipa แล้ว', 'ok');
      } catch {
        toast(href, '');
      }
    };
  }

  function renderGarageLogs() {
    const fList = $('fuelLogList');
    $('fuelCountTag').textContent = state.logs.fuel.length + ' รายการ';
    fList.innerHTML = state.logs.fuel.length
      ? state.logs.fuel.slice(0, 8).map((x) => `<div class="preset-row"><div><strong>⛽ เติมน้ำมัน</strong><small>${x.date} · ODO ${Number(x.odo || 0).toLocaleString()} กม.</small></div></div>`).join('')
      : '<p class="hint">ยังไม่มีประวัติเติมน้ำมัน</p>';

    const sList = $('serviceLogList');
    sList.innerHTML = state.logs.service.length
      ? state.logs.service.map((x, idx) => `<div class="preset-row"><div><strong>${x.title}</strong><small>${x.date} · ODO ${Number(x.odo || 0).toLocaleString()} กม.</small></div><div class="row-actions tight"><span class="tag">${Number(x.cost || 0).toLocaleString()} ฿</span><button class="btn danger small" type="button" data-del-svc="${idx}">ลบ</button></div></div>`).join('')
      : '<p class="hint">ยังไม่มีรายการบำรุงรักษา</p>';
    sList.querySelectorAll('[data-del-svc]').forEach((b) => {
      b.onclick = () => {
        state.logs.service.splice(Number(b.dataset.delSvc), 1);
        saveJson(STORAGE_LOGS, state.logs);
        renderGarageLogs();
      };
    });

    const tList = $('tripList');
    tList.innerHTML = state.logs.trips.length
      ? state.logs.trips.map((x) => `<div class="preset-row"><div><strong>${x.distanceKm} กม. · ${x.duration}</strong><small>${x.date} · Max ${x.maxSpeed} km/h</small></div></div>`).join('')
      : '<p class="hint">ยังไม่มีทริปที่บันทึก กด "เริ่มจับทริป GPS" ที่หน้าหลัก</p>';
  }

  function haversineKm(a, b) {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLon = ((b.lon - a.lon) * Math.PI) / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function formatDuration(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function startHudTrip() {
    if (!navigator.geolocation) return toast('อุปกรณ์นี้ไม่รองรับ GPS', 'bad');
    state.hud.startTs = Date.now();
    state.hud.maxSpeed = 0;
    state.hud.tripKm = 0;
    state.hud.lastPos = null;
    $('btnStartHud').disabled = true;
    $('btnStopHud').disabled = false;
    $('hudStatusTag').textContent = 'กำลังจับ GPS';
    $('hudStatusTag').className = 'tag ok';
    state.hud.timer = setInterval(() => {
      $('hudElapsed').textContent = formatDuration(Math.floor((Date.now() - state.hud.startTs) / 1000));
    }, 1000);
    state.hud.watchId = navigator.geolocation.watchPosition((pos) => {
      const spKmh = pos.coords.speed != null && pos.coords.speed >= 0 ? Math.round(pos.coords.speed * 3.6) : 0;
      if (spKmh > state.hud.maxSpeed) state.hud.maxSpeed = spKmh;
      const cur = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      if (state.hud.lastPos) {
        const d = haversineKm(state.hud.lastPos, cur);
        if (d > 0.003 && d < 2) state.hud.tripKm += d;
      }
      state.hud.lastPos = cur;
      $('hudSpeed').textContent = String(spKmh);
      $('hudMaxSpeed').textContent = String(state.hud.maxSpeed);
      $('hudTripKm').textContent = state.hud.tripKm.toFixed(2);
      document.querySelector('.hud-card').classList.toggle('alert-speed', spKmh > state.hud.speedLimit);
    }, () => {
      $('hudStatusTag').textContent = 'รอสัญญาณ GPS';
      $('hudStatusTag').className = 'tag warn';
    }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 });
  }

  function stopHudTrip() {
    if (state.hud.watchId != null) navigator.geolocation.clearWatch(state.hud.watchId);
    if (state.hud.timer) clearInterval(state.hud.timer);
    state.hud.watchId = null;
    const dur = formatDuration(Math.floor((Date.now() - state.hud.startTs) / 1000));
    state.logs.trips.unshift({
      date: new Date().toLocaleString(),
      distanceKm: state.hud.tripKm.toFixed(2),
      maxSpeed: state.hud.maxSpeed,
      duration: dur
    });
    saveJson(STORAGE_LOGS, state.logs);
    renderGarageLogs();
    $('btnStartHud').disabled = false;
    $('btnStopHud').disabled = true;
    $('hudStatusTag').textContent = 'บันทึกแล้ว';
    $('hudStatusTag').className = 'tag';
    document.querySelector('.hud-card').classList.remove('alert-speed');
    toast('บันทึกทริปเรียบร้อย', 'ok');
  }

  function compareSemver(a, b) {
    const pa = String(a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    }
    return 0;
  }

  async function checkForUpdates(silent) {
    const status = $('updateStatusText');
    const banner = $('updateBanner');
    const btn = $('btnCheckUpdate');
    if (!silent) {
      btn.disabled = true;
      status.textContent = state.lang === 'th' ? 'กำลังตรวจสอบเวอร์ชันล่าสุดจาก GitHub…' : 'Checking GitHub Releases…';
    }
    try {
      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (res.status === 404) {
        banner.hidden = true;
        status.textContent = state.lang === 'th'
          ? `ยังไม่มี Release บน GitHub (เวอร์ชันปัจจุบัน v${APP_VERSION})`
          : `No GitHub Release published yet (current v${APP_VERSION})`;
        if (!silent) toast('ยังไม่มี Release ใหม่บน GitHub', '');
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const latest = String(data.tag_name || '').replace(/^v/i, '');
      if (latest && compareSemver(latest, APP_VERSION) > 0) {
        const ipaAsset = Array.isArray(data.assets)
          ? data.assets.find((a) => String(a.name || '').toLowerCase().endsWith('.ipa'))
          : null;
        $('updateNewVer').textContent = (state.lang === 'th' ? 'พบเวอร์ชันใหม่: ' : 'New version available: ') + 'v' + latest;
        $('updateNotes').textContent = (data.body || '').trim().slice(0, 320) || (state.lang === 'th' ? 'อัปเดตและปรับปรุงประสิทธิภาพ' : 'Bug fixes and improvements');
        $('updateDownloadLink').href = ipaAsset ? ipaAsset.browser_download_url : (data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`);
        banner.hidden = false;
        status.textContent = state.lang === 'th'
          ? `มีเวอร์ชันใหม่ v${latest} (ปัจจุบัน v${APP_VERSION})`
          : `Update v${latest} available (current v${APP_VERSION})`;
        toast('พบเวอร์ชันใหม่ v' + latest, 'ok');
      } else {
        banner.hidden = true;
        status.textContent = state.lang === 'th'
          ? `คุณใช้เวอร์ชันล่าสุดแล้ว (v${APP_VERSION})`
          : `You are up to date (v${APP_VERSION})`;
        if (!silent) toast('ใช้เวอร์ชันล่าสุดแล้ว', 'ok');
      }
    } catch {
      if (!silent) {
        status.textContent = state.lang === 'th'
          ? 'ตรวจสอบอัปเดตไม่ได้ (อาจยังต่อ Wi-Fi รถที่ไม่มีอินเทอร์เน็ต)'
          : 'Could not check updates (no internet connection)';
        toast('ตรวจสอบอัปเดตไม่ได้ (ไม่มีอินเทอร์เน็ต)', 'bad');
      }
    } finally {
      if (!silent) btn.disabled = false;
    }
  }

  init();
})();
