/* ===========================================================
   scene.js — 三维展厅场景构建（自包含，依赖全局 THREE）
   几何全部由 window.SHOWROOM 驱动：矩形分区 + 展项按 kind 生成
   =========================================================== */
window.HallScene = (function () {
  const S = window.SHOWROOM;
  const W = S.W, D = S.D, H = S.H, CEIL = S.CEIL;
  const OX = -W / 2, OZ = -D / 2;
  const px = function (x) { return x + OX; };
  const pz = function (z) { return z + OZ; };

  let root, hall, wallG, ceilG, furnG, routeG, labelG, columnG, southG;
  const labels = [];
  let labelOn = true;
  let ceilUserOn = true, cutOn = false;

  /* ---------------- 基础几何工具 ---------------- */
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  function box(parent, w, h, d, mat, x, yBase, z, ry) {
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(px(x), yBase + h / 2, pz(z));
    if (ry) m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function plate(parent, w, h, mat, x, y, z, rx, ry) {
    const m = new THREE.Mesh(planeGeo, mat);
    m.scale.set(w, h, 1);
    m.position.set(px(x), y, pz(z));
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cylMesh(parent, rt, rb, h, seg, mat, x, yBase, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(px(x), yBase + h / 2, pz(z));
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ---------------- 材质 ---------------- */
  let M = {};
  function std(color, o) {
    o = o || {};
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: o.rough === undefined ? 0.85 : o.rough,
      metalness: o.metal === undefined ? 0.0 : o.metal,
      emissive: new THREE.Color(o.emissive || 0x000000),
      emissiveIntensity: o.ei === undefined ? 1 : o.ei,
      transparent: !!o.opacity && o.opacity < 1,
      opacity: o.opacity === undefined ? 1 : o.opacity,
      side: o.side || THREE.FrontSide,
      depthWrite: o.opacity === undefined || o.opacity >= 1
    });
  }
  function initMaterials() {
    M.wall = std(0x1B2721, { rough: 0.9 });
    M.wallDark = std(0x14241C, { rough: 0.9 });
    M.floorBase = std(0x0A1512, { rough: 0.95 });
    M.column = std(0x2E3A35, { rough: 0.62, metal: 0.15 });
    M.metal = std(0x9AA3A0, { rough: 0.32, metal: 0.85 });
    M.dark = std(0x101A16, { rough: 0.6 });
    M.wood = std(0xB98F5E, { rough: 0.62 });
    M.cream = std(0xD9D5C9, { rough: 0.85 });
    M.green = std(0x38C15A, { rough: 0.5, emissive: 0x1E7A38, ei: 0.35 });
    M.greenDim = std(0x2E9A5F, { rough: 0.6 });
    M.glass = new THREE.MeshPhysicalMaterial({
      color: 0xCFE9E0, roughness: 0.08, metalness: 0, transparent: true,
      opacity: 0.18, transmission: 0.65, thickness: 0.02
    });
    M.cove = new THREE.MeshBasicMaterial({ color: 0xFFF6E2 });
    M.line = new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.55 });
  }

  /* ---------------- canvas 贴图 ---------------- */
  function texCanvas(w, h, draw, opt) {
    opt = opt || {};
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = opt.aniso || 8;
    if (opt.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opt.repeat[0], opt.repeat[1]); }
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function wrapText(g, text, x, y, maxW, lh) {
    let line = '', yy = y;
    for (const ch of String(text)) {
      if (g.measureText(line + ch).width > maxW) { g.fillText(line, x, yy); line = ch; yy += lh; }
      else line += ch;
    }
    if (line) g.fillText(line, x, yy);
    return yy;
  }

  /* ---------------- 地面 ---------------- */
  function buildFloor() {
    const f = new THREE.Group();
    const SX = S.STEPX, DD = S.D, DWf = S.DW;
    box(f, SX + 1.6, 0.5, DWf + 1.6, M.floorBase, SX / 2, -0.5, DWf / 2);
    box(f, W - SX + 1.6, 0.5, DD + 1.6, M.floorBase, (SX + W) / 2, -0.5, DD / 2);

    // 主地面：深色微光 + 细网格
    const floorTex = texCanvas(512, 512, function (g, w, h) {
      g.fillStyle = '#0E1B16'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(120,200,160,0.10)'; g.lineWidth = 1;
      for (let i = 0; i <= w; i += 64) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
      }
    }, { repeat: [10, 4] });
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex, roughness: 0.42, metalness: 0.06, color: 0xFFFFFF
    });
    const top = plate(f, SX, DWf, floorMat, SX / 2, 0.001, DWf / 2, -Math.PI / 2);
    plate(f, W - SX, DD, floorMat, (SX + W) / 2, 0.001, DD / 2, -Math.PI / 2);

    // 分区地毯色块（半透明，边界即图纸分区线）
    S.zones.forEach(function (z) {
      const c = new THREE.Color(z.color);
      const mat = new THREE.MeshStandardMaterial({
        color: c, roughness: 0.9, metalness: 0.0, transparent: true, opacity: 0.16
      });
      plate(f, z.x2 - z.x1 - 0.12, z.z2 - z.z1 - 0.12, mat,
        (z.x1 + z.x2) / 2, 0.006, (z.z1 + z.z2) / 2, -Math.PI / 2);
      // 分区轮廓
      const edge = new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.22 });
      const t = 0.05, w = z.x2 - z.x1 - 0.12, d = z.z2 - z.z1 - 0.12;
      const cx = (z.x1 + z.x2) / 2, cz = (z.z1 + z.z2) / 2;
      plate(f, w, t, edge, cx, 0.008, cz - d / 2, -Math.PI / 2);
      plate(f, w, t, edge, cx, 0.008, cz + d / 2, -Math.PI / 2);
      plate(f, t, d, edge, cx - w / 2, 0.008, cz, -Math.PI / 2);
      plate(f, t, d, edge, cx + w / 2, 0.008, cz, -Math.PI / 2);
      void top;
    });
    return f;
  }

  /* ---------------- 墙体 / 吊顶 / 柱 ---------------- */
  function buildArchitecture() {
    const g = new THREE.Group();
    const T = 0.18;
    const wn = S.win || { sill: 0.2, head: 2.95, mullion: 1.5, northGlass: [], northPier: [], westGlass: [], westPier: [] };
    const sill = wn.sill, head = wn.head, hh = head - sill;

    /* 一段玻璃幕墙：下槛 / 上槛 / 边挺 / 竖挺 / 玻璃面。alongX=true 表示沿 x 走向（南北墙面） */
    function glazing(len, cx, cz, alongX) {
      if (len < 0.12) return;
      const bar = 0.075, dep = 0.10;
      if (alongX) {
        box(g, len, bar, dep, M.metal, cx, sill, cz);
        box(g, len, bar, dep, M.metal, cx, head - bar, cz);
        box(g, bar, hh, dep, M.metal, cx - len / 2 + bar / 2, sill, cz);
        box(g, bar, hh, dep, M.metal, cx + len / 2 - bar / 2, sill, cz);
        const n = Math.max(1, Math.round(len / wn.mullion));
        for (let i = 1; i < n; i++) box(g, 0.055, hh, dep, M.metal, cx - len / 2 + len * i / n, sill, cz);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.05, hh - 0.05), M.glass);
        pane.position.set(px(cx), sill + hh / 2, pz(cz));
        pane.renderOrder = 2;
        g.add(pane);
      } else {
        box(g, dep, bar, len, M.metal, cx, sill, cz);
        box(g, dep, bar, len, M.metal, cx, head - bar, cz);
        box(g, dep, hh, bar, M.metal, cx, sill, cz - len / 2 + bar / 2);
        box(g, dep, hh, bar, M.metal, cx, sill, cz + len / 2 - bar / 2);
        const n = Math.max(1, Math.round(len / wn.mullion));
        for (let i = 1; i < n; i++) box(g, dep, hh, 0.055, M.metal, cx, sill, cz - len / 2 + len * i / n);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.05, hh - 0.05), M.glass);
        pane.rotation.y = Math.PI / 2;
        pane.position.set(px(cx), sill + hh / 2, pz(cz));
        pane.renderOrder = 2;
        g.add(pane);
      }
    }

    /* 一个洞口：窗下墙 + 过梁 + 幕墙 */
    function openingN(x1, x2) {
      const len = x2 - x1, cx = (x1 + x2) / 2;
      if (len < 0.02) return;
      box(g, len, sill, T, M.wall, cx, 0, -T / 2);
      box(g, len, H - head, T, M.wall, cx, head, -T / 2);
      glazing(len, cx, -T / 2, true);
    }
    function openingW(z1, z2) {
      const len = z2 - z1, cz = (z1 + z2) / 2;
      if (len < 0.02) return;
      box(g, T, sill, len, M.wall, -T / 2, 0, cz);
      box(g, T, H - head, len, M.wall, -T / 2, head, cz);
      glazing(len, -T / 2, cz, false);
    }

    // 北墙：窗间墙垛 + 6 段幕墙（图纸 1300mm 垛 / 2950mm 窗洞）
    wn.northPier.forEach(function (r) {
      box(g, r[1] - r[0], H, T, M.wall, (r[0] + r[1]) / 2, 0, -T / 2);
    });
    wn.northGlass.forEach(function (r) { openingN(r[0], r[1]); });

    const SXs = S.STEPX, DDs = S.D, DWs = S.DW;
    const wallSouth = new THREE.Group();
    box(wallSouth, SXs + T, H, T, M.wall, SXs / 2, 0, DWs + T / 2);
    box(wallSouth, W - SXs + T, H, T, M.wall, (SXs + W) / 2, 0, DDs + T / 2);
    box(wallSouth, T, H, DDs - DWs, M.wall, SXs + T / 2, 0, (DWs + DDs) / 2);
    g.add(wallSouth);
    box(g, T, H, D + T * 2, M.wall, W + T / 2, 0, D / 2);
    // 西墙：5.71m 幕墙 + 1.3m 墙垛 + 入口洞口 + 1.4m 墙垛（图纸墙线缺失段）
    const e = S.entry;
    wn.westPier.forEach(function (r) {
      box(g, T, H, r[1] - r[0], M.wall, -T / 2, 0, (r[0] + r[1]) / 2);
    });
    wn.westGlass.forEach(function (r) { openingW(r[0], r[1]); });
    // 入口洞口：上部过梁（2.35 以上为墙，以下由 buildEntrance 装玻璃门）
    box(g, T, H - 2.35, e.z2 - e.z1, M.wall, -T / 2, 2.35, (e.z1 + e.z2) / 2);
    // 西墙南端收边（墙垛 11.355 至南墙 11.45）
    box(g, T, H, Math.max(0, D - 11.355), M.wall, -T / 2, 0, (11.355 + D) / 2);

    // 墙面踢脚 / 竖向木饰带
    box(g, W, 0.09, 0.05, M.dark, W / 2, 0, 0.05);
    box(g, W, 0.09, 0.05, M.dark, W / 2, 0, D - 0.05);

    // 吊顶
    const ceil = new THREE.Group();
    const ceilMat = std(0x11201A, { rough: 0.95 });
    plate(ceil, S.STEPX, S.DW, ceilMat, S.STEPX / 2, CEIL, S.DW / 2, Math.PI / 2);
    plate(ceil, W - S.STEPX, S.D, ceilMat, (S.STEPX + W) / 2, CEIL, S.D / 2, Math.PI / 2);
    // 灯槽（横向长条灯带）
    for (let i = 0; i < 5; i++) {
      const z = 1.4 + i * 2.35;
      const strip = new THREE.Mesh(planeGeo, M.cove);
      strip.scale.set(W - 1.6, 0.16, 1);
      strip.position.set(px(W / 2), CEIL - 0.03, pz(z));
      strip.rotation.x = Math.PI / 2;
      ceil.add(strip);
    }
    // 轨道射灯
    S.zones.forEach(function (z) {
      for (let k = 0; k < 3; k++) {
        const x = z.x1 + (z.x2 - z.x1) * (0.22 + k * 0.28);
        const zz = z.z1 + (z.z2 - z.z1) * 0.5;
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 12), M.dark);
        can.position.set(px(x), CEIL - 0.10, pz(zz));
        ceil.add(can);
      }
    });
    return { arch: g, ceil: ceil, wallSouth: wallSouth };
  }

  function buildColumns() {
    const g = new THREE.Group();
    S.columns.forEach(function (c) {
      box(g, c.w, H, c.d, M.column, c.x, 0, c.z);
      // 柱脚灯带
      const ring = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.35 }));
      ring.scale.set(c.w + 0.5, c.d + 0.5, 1);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(px(c.x), 0.012, pz(c.z));
      g.add(ring);
    });
    return g;
  }

  /* ---------------- 入口 ---------------- */
  function buildEntrance() {
    const g = new THREE.Group();
    const e = S.entry;
    const w = e.z2 - e.z1;
    // 玻璃门扇 + 竖框
    const door = new THREE.Mesh(planeGeo, M.glass);
    door.scale.set(w, 2.35, 1);
    door.rotation.y = Math.PI / 2;
    door.position.set(px(0), 2.35 / 2, pz((e.z1 + e.z2) / 2));
    g.add(door);
    for (let i = 0; i <= 4; i++) {
      const zz = e.z1 + w * (i / 4);
      box(g, 0.06, 2.35, 0.06, M.metal, 0, 0, zz);
    }
    box(g, 0.06, 0.09, w, M.metal, 0, 2.30, (e.z1 + e.z2) / 2);
    box(g, 0.06, 0.09, w, M.metal, 0, 0.02, (e.z1 + e.z2) / 2);
    // 门头灯箱
    const sign = texCanvas(1024, 160, function (gg, cw, ch) {
      gg.fillStyle = '#0B1D16'; gg.fillRect(0, 0, cw, ch);
      gg.fillStyle = '#7ED957';
      gg.font = 'bold 78px "PingFang SC","Microsoft YaHei",sans-serif';
      gg.textBaseline = 'middle';
      gg.fillText('智慧农业 AI 展厅', 60, ch / 2);
      gg.fillStyle = 'rgba(255,255,255,0.55)';
      gg.font = '34px Helvetica,Arial,sans-serif';
      gg.fillText('SMART AGRICULTURE · AI SHOWROOM', 640, ch / 2 + 4);
    });
    const signMesh = new THREE.Mesh(planeGeo, new THREE.MeshStandardMaterial({
      map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.9, roughness: 0.6
    }));
    signMesh.scale.set(3.4, 0.53, 1);
    signMesh.rotation.y = Math.PI / 2;
    signMesh.position.set(px(-0.12), 2.86, pz((e.z1 + e.z2) / 2));
    g.add(signMesh);
    return g;
  }

  /* ---------------- 展项通用构件 ---------------- */
  function panelMesh(w, h, tex, opt) {
    opt = opt || {};
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xffffff, emissiveMap: tex,
      emissiveIntensity: opt.ei === undefined ? 0.72 : opt.ei,
      roughness: 0.55, metalness: 0.05
    });
    const m = new THREE.Mesh(planeGeo, mat);
    m.scale.set(w, h, 1);
    return m;
  }
  function wallPanel(g, x, z, w, h, yBase, tex, ry) {
    const p = panelMesh(w, h, tex);
    p.position.set(px(x), yBase + h / 2, pz(z));
    p.rotation.y = ry || 0;
    g.add(p);
    // 边框
    const frame = std(0x1A2B23, { rough: 0.5, metal: 0.4 });
    const fw = 0.06;
    const fg = new THREE.Group();
    box(fg, w + fw * 2, fw, 0.05, frame, x, yBase + h, z, ry || 0);
    box(fg, w + fw * 2, fw, 0.05, frame, x, yBase - fw, z, ry || 0);
    g.add(fg);
    return p;
  }
  function kiosk(g, x, z, w, h, d, title, tex) {
    box(g, w, 0.95, d, M.dark, x, 0, z);
    const p = panelMesh(w * 0.9, h, tex, { ei: 0.85 });
    p.position.set(px(x), 0.95 + h / 2, pz(z - d / 2 - 0.001));
    p.rotation.y = Math.PI;
    g.add(p);
    void title;
  }
  function plinth(g, x, z, r, h, tex) {
    cylMesh(g, r, r * 1.06, h, 32, M.cream, x, 0, z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.55, r * 0.95, 40), new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(px(x), h + 0.012, pz(z));
    g.add(ring);
    if (tex) {
      const p = panelMesh(r * 1.5, r * 1.5, tex, { ei: 0.9 });
      p.position.set(px(x), h + r * 0.8, pz(z) + r * 0.8);
      g.add(p);
    }
  }
  function plant(g, x, z, s) {
    s = s || 1;
    cylMesh(g, 0.22 * s, 0.18 * s, 0.42 * s, 16, M.dark, x, 0, z);
    const leaf = std(0x2F6B3F, { rough: 0.9 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.16 * s, 0.7 * s, 6), leaf);
      m.position.set(px(x + Math.cos(a) * 0.12 * s), 0.42 * s + 0.35 * s, pz(z + Math.sin(a) * 0.12 * s));
      m.rotation.z = Math.cos(a) * 0.35;
      m.rotation.x = Math.sin(a) * 0.35;
      m.castShadow = true;
      g.add(m);
    }
  }
  function chair(g, x, z, ry) {
    const m = std(0x1F3A2E, { rough: 0.8 });
    const seat = box(g, 0.48, 0.08, 0.48, m, x, 0.44, z, ry);
    box(g, 0.48, 0.5, 0.07, m, x + Math.sin(ry) * -0.2, 0.52, z + Math.cos(ry) * -0.2, ry);
    void seat;
  }
  function sofa(g, x, z, w, ry) {
    const m = std(0x24463A, { rough: 0.85 });
    box(g, w, 0.38, 0.86, m, x, 0.10, z, ry);
    box(g, w, 0.42, 0.16, m, x + Math.sin(ry) * 0.35, 0.48, z + Math.cos(ry) * 0.35, ry);
    box(g, 0.14, 0.28, 0.86, m, x - Math.cos(ry) * (w / 2 - 0.07), 0.48, z + Math.sin(ry) * (w / 2 - 0.07), ry);
    box(g, 0.14, 0.28, 0.86, m, x + Math.cos(ry) * (w / 2 - 0.07), 0.48, z - Math.sin(ry) * (w / 2 - 0.07), ry);
  }

  /* ---------------- 分区内容 ---------------- */
  function zoneBrand(g, z) {
    const tex = texCanvas(1400, 760, function (gg, w, h) {
      const grd = gg.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#0B3B2A'); grd.addColorStop(0.55, '#14513A'); grd.addColorStop(1, '#0A2A1E');
      gg.fillStyle = grd; gg.fillRect(0, 0, w, h);
      gg.strokeStyle = 'rgba(126,217,87,0.35)'; gg.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        gg.beginPath(); gg.arc(w * 0.80, h * 0.5, 60 + i * 46, 0, Math.PI * 2); gg.stroke();
      }
      gg.fillStyle = '#FFFFFF';
      gg.font = 'bold 96px "PingFang SC","Microsoft YaHei",sans-serif';
      gg.fillText('AI + 农业', 90, 250);
      gg.fillText('= 中国方案', 90, 372);
      gg.fillStyle = '#7ED957';
      gg.font = '40px "PingFang SC","Microsoft YaHei",sans-serif';
      gg.fillText('麦麦科技集团 · 智慧农业 AI 展厅', 92, 470);
      gg.fillStyle = 'rgba(255,255,255,0.5)';
      gg.font = '28px Helvetica,Arial,sans-serif';
      gg.fillText('MAIMAI TECHNOLOGY · AGRICULTURAL AI', 92, 528);
      gg.fillStyle = '#7ED957'; gg.fillRect(92, 570, 220, 8);
    });
    wallPanel(g, z.x1 + 0.25, (z.z1 + z.z2) / 2, 5.2, 2.82, 0.10, tex, Math.PI / 2);
    // 接待台
    const dx = z.x1 + 2.9, dz = z.z2 - 1.2;
    box(g, 2.6, 1.05, 0.72, M.cream, dx, 0, dz);
    box(g, 2.72, 0.06, 0.84, M.greenDim, dx, 1.05, dz);
    plant(g, z.x1 + 0.9, z.z2 - 0.9, 1.1);
    plant(g, z.x1 + 0.9, z.z1 + 1.0, 1.1);
    // 立式导览屏
    kiosk(g, z.x1 + 4.8, z.z2 - 1.0, 0.9, 1.15, 0.22, '导览', texCanvas(440, 560, function (gg, w, h) {
      gg.fillStyle = '#08120E'; gg.fillRect(0, 0, w, h);
      gg.fillStyle = '#7ED957'; gg.font = 'bold 40px "PingFang SC",sans-serif';
      gg.fillText('参观路线', 32, 70);
      gg.strokeStyle = '#7ED957'; gg.lineWidth = 4;
      gg.beginPath(); gg.moveTo(50, 130); gg.lineTo(50, 470); gg.stroke();
      for (let i = 0; i < 8; i++) {
        gg.beginPath(); gg.arc(50, 150 + i * 44, 9, 0, Math.PI * 2); gg.fillStyle = '#7ED957'; gg.fill();
        gg.fillStyle = 'rgba(255,255,255,0.8)'; gg.font = '24px "PingFang SC",sans-serif';
        gg.fillText('0' + (i + 1) + '  ' + S.zones[i].name.split(' · ')[0], 76, 158 + i * 44);
        gg.fillStyle = '#7ED957';
      }
    }));
  }

  function zoneTimeline(g, z) {
    const tex = texCanvas(1800, 620, function (gg, w, h) {
      gg.fillStyle = '#0B3B2A'; gg.fillRect(0, 0, w, h);
      gg.strokeStyle = 'rgba(126,217,87,0.6)'; gg.lineWidth = 6;
      gg.beginPath(); gg.moveTo(80, h * 0.62); gg.lineTo(w - 80, h * 0.62); gg.stroke();
      const items = [['2015', '集团创立'], ['2019', '中关村高新'], ['2021', '物联网平台'], ['2023', '迈智未来'], ['2024', '专精特新'], ['2025', 'Pre-A 11 亿'], ['2026', '全球化']];
      items.forEach(function (it, i) {
        const x = 110 + i * ((w - 200) / (items.length - 1));
        gg.beginPath(); gg.arc(x, h * 0.62, 14, 0, Math.PI * 2); gg.fillStyle = '#7ED957'; gg.fill();
        gg.fillStyle = '#FFFFFF'; gg.font = 'bold 52px Helvetica,Arial,sans-serif';
        gg.textAlign = 'center'; gg.fillText(it[0], x, h * 0.42);
        gg.fillStyle = 'rgba(255,255,255,0.72)'; gg.font = '30px "PingFang SC",sans-serif';
        gg.fillText(it[1], x, h * 0.86);
      });
      gg.textAlign = 'left';
      gg.fillStyle = '#7ED957'; gg.font = 'bold 34px "PingFang SC",sans-serif';
      gg.fillText('11 年 · 6 次关键跃迁', 90, 70);
    });
    wallPanel(g, (z.x1 + z.x2) / 2, z.z1 + 0.22, 6.4, 2.2, 0.95, tex, 0);
    // 地面时间轴灯带
    plate(g, z.x2 - z.x1 - 1.2, 0.05, M.line, (z.x1 + z.x2) / 2, 0.014, (z.z1 + z.z2) / 2, -Math.PI / 2);
  }

  function zoneCore(g, z) {
    const tex = texCanvas(1300, 800, function (gg, w, h) {
      gg.fillStyle = '#08131A'; gg.fillRect(0, 0, w, h);
      gg.strokeStyle = 'rgba(56,193,90,0.5)'; gg.lineWidth = 3;
      const cx = w / 2, cy = h * 0.46;
      for (let r = 90; r < 300; r += 55) {
        gg.beginPath(); gg.arc(cx, cy, r, 0, Math.PI * 2); gg.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        gg.beginPath(); gg.moveTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
        gg.lineTo(cx + Math.cos(a) * 300, cy + Math.sin(a) * 300); gg.stroke();
      }
      gg.fillStyle = '#7ED957';
      gg.beginPath(); gg.arc(cx, cy, 34, 0, Math.PI * 2); gg.fill();
      gg.fillStyle = '#FFFFFF'; gg.font = 'bold 44px "PingFang SC",sans-serif'; gg.textAlign = 'center';
      gg.fillText('作物生长大模型', cx, h - 120);
      gg.fillStyle = 'rgba(255,255,255,0.6)'; gg.font = '26px Helvetica,Arial,sans-serif';
      gg.fillText('20+ 大品类 · 300+ 小品类 · 2000+ 场景模型', cx, h - 66);
      gg.textAlign = 'left';
    });
    wallPanel(g, (z.x1 + z.x2) / 2, z.z1 + 0.22, 4.6, 2.6, 0.35, tex, 0);
    // 三个数据立柱
    ['270+ 研发', '30+ 专利', '180+ 软著'].forEach(function (t, i) {
      const x = z.x1 + 1.6 + i * 2.0, zz = z.z2 - 1.5;
      cylMesh(g, 0.30, 0.34, 1.15, 24, M.dark, x, 0, zz);
      const p = panelMesh(0.56, 0.72, texCanvas(240, 300, function (gg, w, h) {
        gg.fillStyle = '#0B1A14'; gg.fillRect(0, 0, w, h);
        gg.fillStyle = '#7ED957'; gg.font = 'bold 44px Helvetica,Arial,sans-serif'; gg.textAlign = 'center';
        gg.fillText(t.split(' ')[0], w / 2, 130);
        gg.fillStyle = 'rgba(255,255,255,0.75)'; gg.font = '28px "PingFang SC",sans-serif';
        gg.fillText(t.split(' ')[1] || '', w / 2, 196);
      }), { ei: 0.9 });
      p.position.set(px(x), 1.15 + 0.4, pz(zz));
      p.rotation.y = Math.PI;
      g.add(p);
      cylMesh(g, 0.36, 0.36, 0.05, 24, M.green, x, 1.14, zz);
    });
  }

  function zoneProduct(g, z) {
    const tex = texCanvas(1200, 620, function (gg, w, h) {
      gg.fillStyle = '#0A0E14'; gg.fillRect(0, 0, w, h);
      gg.fillStyle = '#7ED957'; gg.font = 'bold 62px "PingFang SC",sans-serif';
      gg.fillText('迈智模', 90, 150);
      gg.fillText('迈智眸', 640, 150);
      gg.fillStyle = 'rgba(255,255,255,0.72)'; gg.font = '32px "PingFang SC",sans-serif';
      wrapText(gg, '企业级大模型应用平台：低代码智能体编排 · RAG 知识库 · 多模型 MaaS', 92, 230, 470, 46);
      wrapText(gg, '视觉感知—识别—训推一体：大小模型协同 · 数据回流闭环 · 6 类国产算力', 642, 230, 470, 46);
      gg.strokeStyle = 'rgba(126,217,87,0.35)'; gg.lineWidth = 2;
      gg.beginPath(); gg.moveTo(600, 90); gg.lineTo(600, 560); gg.stroke();
    });
    wallPanel(g, (z.x1 + z.x2) / 2, z.z2 - 0.22, 4.8, 2.4, 0.9, tex, Math.PI);
    // 三个展台
    [0, 1, 2].forEach(function (i) {
      const x = z.x1 + 1.5 + i * 2.0, zz = (z.z1 + z.z2) / 2 - 0.4;
      plinth(g, x, zz, 0.52, 0.85, texCanvas(300, 300, function (gg, w, h) {
        gg.fillStyle = '#0C1A14'; gg.fillRect(0, 0, w, h);
        gg.strokeStyle = 'rgba(126,217,87,' + (0.4 + i * 0.2) + ')'; gg.lineWidth = 4;
        gg.beginPath(); gg.arc(w / 2, h / 2, 90, 0, Math.PI * 2); gg.stroke();
        gg.fillStyle = '#7ED957'; gg.font = 'bold 34px Helvetica,Arial,sans-serif'; gg.textAlign = 'center';
        gg.fillText(['MODEL', 'VISION', 'EDGE'][i], w / 2, h / 2 + 12);
      }));
    });
  }

  function zoneEmbodied(g, z) {
    // 训练场围栏
    const fenceMat = new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.35 });
    const fx1 = z.x1 + 1.2, fx2 = z.x1 + 5.4, fz1 = z.z1 + 1.2, fz2 = z.z2 - 1.6;
    plate(g, fx2 - fx1, 0.04, fenceMat, (fx1 + fx2) / 2, 0.02, fz1, -Math.PI / 2);
    plate(g, fx2 - fx1, 0.04, fenceMat, (fx1 + fx2) / 2, 0.02, fz2, -Math.PI / 2);
    plate(g, 0.04, fz2 - fz1, fenceMat, fx1, 0.02, (fz1 + fz2) / 2, -Math.PI / 2);
    plate(g, 0.04, fz2 - fz1, fenceMat, fx2, 0.02, (fz1 + fz2) / 2, -Math.PI / 2);
    // 地面农田纹理
    plate(g, fx2 - fx1 - 0.2, fz2 - fz1 - 0.2, std(0x24402A, { rough: 1 }), (fx1 + fx2) / 2, 0.012, (fz1 + fz2) / 2, -Math.PI / 2);

    // 人形机器人
    const bx = (fx1 + fx2) / 2 - 0.6, bz = (fz1 + fz2) / 2;
    const robotBody = std(0xDDE4E0, { rough: 0.45, metal: 0.25 });
    cylMesh(g, 0.17, 0.20, 0.75, 24, robotBody, bx, 0.55, bz);
    box(g, 0.34, 0.30, 0.22, robotBody, bx, 1.30, bz);
    box(g, 0.24, 0.20, 0.20, M.dark, bx, 1.62, bz);       // 头
    const eye = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ color: 0x7ED957 }));
    eye.scale.set(0.16, 0.05, 1);
    eye.position.set(px(bx), 1.72, pz(bz) + 0.105);
    g.add(eye);
    // 腿
    [-0.11, 0.11].forEach(function (dx) {
      cylMesh(g, 0.07, 0.07, 0.55, 12, M.dark, bx + dx, 0, bz);
    });
    // 手臂
    [-0.26, 0.26].forEach(function (dx) {
      const arm = cylMesh(g, 0.05, 0.05, 0.62, 12, robotBody, bx + dx, 0.78, bz);
      arm.rotation.z = dx > 0 ? -0.18 : 0.18;
    });
    // 协作机械臂
    const ax = fx2 - 1.0, az = fz1 + 1.0;
    cylMesh(g, 0.16, 0.18, 0.10, 20, M.dark, ax, 0, az);
    const seg1 = cylMesh(g, 0.06, 0.06, 0.62, 14, M.cream, ax, 0.10, az);
    seg1.position.y = 0.10 + 0.31; seg1.rotation.x = -0.25;
    const seg2 = cylMesh(g, 0.05, 0.05, 0.52, 14, M.cream, ax + 0.14, 0.72, az);
    seg2.rotation.z = -0.9;
    // 训练场景屏幕
    const tex = texCanvas(1100, 620, function (gg, w, h) {
      gg.fillStyle = '#08120E'; gg.fillRect(0, 0, w, h);
      gg.fillStyle = '#7ED957'; gg.font = 'bold 46px "PingFang SC",sans-serif';
      gg.fillText('具身智能训练中心', 60, 88);
      const steps = ['数据采集', '标注', '训练', '验证', '回流'];
      steps.forEach(function (s, i) {
        const x = 90 + i * 196;
        gg.beginPath(); gg.arc(x + 40, 250, 42, 0, Math.PI * 2);
        gg.fillStyle = 'rgba(126,217,87,0.16)'; gg.fill();
        gg.strokeStyle = '#7ED957'; gg.lineWidth = 3; gg.stroke();
        gg.fillStyle = '#FFFFFF'; gg.font = 'bold 30px "PingFang SC",sans-serif'; gg.textAlign = 'center';
        gg.fillText(s, x + 40, 262);
        gg.textAlign = 'left';
        if (i < 4) { gg.strokeStyle = 'rgba(126,217,87,0.5)'; gg.beginPath(); gg.moveTo(x + 90, 250); gg.lineTo(x + 150, 250); gg.stroke(); }
      });
      gg.fillStyle = 'rgba(255,255,255,0.6)'; gg.font = '30px "PingFang SC",sans-serif';
      gg.fillText('人形机器人 1 台 · 协作机械臂 2 台 · 1:1 模拟农田场景', 90, 420);
    });
    wallPanel(g, (z.x1 + z.x2) / 2, z.z1 + 0.22, 4.4, 2.2, 0.9, tex, 0);
  }

  function zoneSandbox(g, z) {
    const cx = (z.x1 + z.x2) / 2, cz = (z.z1 + z.z2) / 2 + 0.35;
    // 沙盘台
    box(g, 3.6, 0.72, 2.4, M.dark, cx, 0, cz);
    box(g, 3.72, 0.06, 2.52, M.cream, cx, 0.72, cz);
    // 沙盘地形（低多边形块）
    const terr = std(0x2C4A33, { rough: 1 });
    const build = std(0x9FB3AC, { rough: 0.7 });
    for (let i = 0; i < 14; i++) {
      const gx = cx - 1.6 + (i % 5) * 0.78;
      const gz = cz - 1.0 + Math.floor(i / 5) * 0.66;
      const hh = 0.06 + ((i * 37) % 11) * 0.022;
      box(g, 0.66, hh, 0.56, i % 4 === 0 ? build : terr, gx, 0.78, gz);
    }
    // 沙盘发光边
    const edge = new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.45 });
    plate(g, 3.74, 0.06, edge, cx, 0.795, cz - 1.27, -Math.PI / 2);
    plate(g, 3.74, 0.06, edge, cx, 0.795, cz + 1.27, -Math.PI / 2);
    // 三块场景屏（半围合）
    const tex = texCanvas(1200, 640, function (gg, w, h) {
      gg.fillStyle = '#0A1410'; gg.fillRect(0, 0, w, h);
      gg.fillStyle = '#7ED957'; gg.font = 'bold 44px "PingFang SC",sans-serif';
      gg.fillText('三大业务场景', 60, 78);
      ['华中智慧农业小镇', '宁夏葡萄 AI 大模型', '港口安全生产平台'].forEach(function (t, i) {
        const y = 180 + i * 130;
        gg.fillStyle = 'rgba(126,217,87,0.14)'; roundRect(gg, 60, y - 40, w - 120, 96, 12); gg.fill();
        gg.fillStyle = '#FFFFFF'; gg.font = 'bold 38px "PingFang SC",sans-serif';
        gg.fillText(t, 92, y + 16);
        gg.fillStyle = 'rgba(255,255,255,0.55)'; gg.font = '26px "PingFang SC",sans-serif';
        gg.fillText(['一镇一馆两平台 · 140 余亩', '国内首个葡萄种植场景大模型', 'AI 视觉 + 大模型全域管控'][i], 92, y + 48);
      });
    });
    wallPanel(g, cx, z.z1 + 0.22, 4.2, 2.3, 0.85, tex, 0);
    // 触控桌面
    box(g, 1.6, 0.78, 0.9, M.dark, z.x2 - 1.4, 0, z.z2 - 1.2);
    plate(g, 1.5, 0.82, panelMesh(1.5, 0.82, texCanvas(600, 340, function (gg, w, h) {
      gg.fillStyle = '#08130F'; gg.fillRect(0, 0, w, h);
      gg.strokeStyle = '#7ED957'; gg.lineWidth = 3;
      gg.strokeRect(30, 30, w - 60, h - 60);
      gg.fillStyle = '#7ED957'; gg.font = 'bold 34px "PingFang SC",sans-serif';
      gg.fillText('场景切换', 60, 100);
      gg.fillStyle = 'rgba(255,255,255,0.6)'; gg.font = '26px "PingFang SC",sans-serif';
      gg.fillText('点击沙盘 · 三场景联动', 60, 160);
    }), { ei: 0.9 }).material, z.x2 - 1.4, 0.785, z.z2 - 1.2, -Math.PI / 2);
  }

  function zoneScreen(g, z) {
    const cx = (z.x1 + z.x2) / 2;
    // LED 主屏 6.0 × 2.4（挂在北墙前）
    const tex = texCanvas(1500, 600, function (gg, w, h) {
      const grd = gg.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#04231A'); grd.addColorStop(1, '#0B4A2E');
      gg.fillStyle = grd; gg.fillRect(0, 0, w, h);
      gg.strokeStyle = 'rgba(126,217,87,0.25)'; gg.lineWidth = 2;
      for (let i = 0; i < 26; i++) { gg.beginPath(); gg.moveTo(i * 60, 0); gg.lineTo(i * 60 - 200, h); gg.stroke(); }
      gg.fillStyle = '#FFFFFF'; gg.font = 'bold 84px "PingFang SC",sans-serif';
      gg.fillText('让每一块农田', 90, 230);
      gg.fillStyle = '#7ED957';
      gg.fillText('都有 AI 大脑', 90, 340);
      gg.fillStyle = 'rgba(255,255,255,0.6)'; gg.font = '30px Helvetica,Arial,sans-serif';
      gg.fillText('MAIMAI AGRICULTURAL AI · GROUP REPORT', 92, 430);
    });
    const screen = wallPanel(g, cx, z.z1 + 0.30, 6.0, 2.4, 0.75, tex, 0);
    void screen;
    // 讲台
    box(g, 1.1, 1.05, 0.55, M.dark, cx - 4.6, 0, z.z1 + 2.2);
    box(g, 1.2, 0.05, 0.62, M.greenDim, cx - 4.6, 1.05, z.z1 + 2.2);
    // 立ち位置灯圈
    [[cx - 3.2, z.z1 + 2.9], [cx - 1.4, z.z1 + 3.3], [cx + 0.6, z.z1 + 3.0]].forEach(function (p) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.36, 32), new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(px(p[0]), 0.02, pz(p[1]));
      g.add(ring);
    });
    // 观影座位（简易）
    for (let i = 0; i < 6; i++) {
      chair(g, cx - 4.4 + i * 1.5, z.z2 - 1.8, 0);
    }
  }

  function zoneLounge(g, z) {
    const cx = (z.x1 + z.x2) / 2, cz = (z.z1 + z.z2) / 2;
    // 地毯
    plate(g, 4.6, 3.2, std(0x3A2E22, { rough: 1 }), cx, 0.012, cz, -Math.PI / 2);
    sofa(g, cx - 1.0, cz - 0.9, 2.4, 0);
    sofa(g, cx - 1.0, cz + 0.9, 2.4, Math.PI);
    box(g, 1.5, 0.38, 0.8, M.wood, cx - 1.0, 0, cz);
    // 生态合作墙
    const tex = texCanvas(1200, 520, function (gg, w, h) {
      gg.fillStyle = '#12241C'; gg.fillRect(0, 0, w, h);
      gg.fillStyle = '#7ED957'; gg.font = 'bold 40px "PingFang SC",sans-serif';
      gg.fillText('生态合作 · 20+ 伙伴', 60, 76);
      const names = ['海光光合组织', '百度', '华为', '蚂蚁集团', '中国农业大学', '中化农业'];
      names.forEach(function (n, i) {
        const x = 60 + (i % 3) * 360, y = 170 + Math.floor(i / 3) * 150;
        gg.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(gg, x, y - 44, 320, 86, 10); gg.fill();
        gg.fillStyle = 'rgba(255,255,255,0.86)'; gg.font = '32px "PingFang SC",sans-serif';
        gg.fillText(n, x + 24, y + 12);
      });
    });
    wallPanel(g, cx, z.z2 - 0.22, 4.4, 2.1, 0.95, tex, Math.PI);
    // 吧台
    box(g, 2.2, 1.05, 0.7, M.wood, z.x2 - 2.0, 0, z.z1 + 1.2);
    plant(g, cx + 1.6, cz - 1.2, 1.0);
    plant(g, cx + 1.6, cz + 1.3, 1.0);
  }


  /* ---------------- 展项：严格按图纸标注逐件摆放 ---------------- */
  function exTex(name, kind) {
    return texCanvas(640, 400, function (g, w, h) {
      g.fillStyle = '#0E1B16'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(126,217,87,0.55)'; g.lineWidth = 6;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = '#7ED957'; g.font = 'bold 22px "PingFang SC",sans-serif';
      g.fillText(String(kind || '').toUpperCase(), 44, 66);
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.font = 'bold 46px "PingFang SC",sans-serif';
      wrapText(g, name, 44, 160, w - 88, 58);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.font = '20px "PingFang SC",sans-serif';
      g.fillText('21F SHOWROOM', 44, h - 40);
    });
  }

  function buildExhibits() {
    const g = new THREE.Group();
    const DD = S.D, DW = S.DW, SX = S.STEPX;
    S.exhibits.forEach(function (ex) {
      const depth = ex.x < SX ? DW : DD;
      const nearNorth = ex.z < 2.6;
      const nearSouth = ex.z > depth - 2.6;
      const ry = nearNorth ? 0 : (nearSouth ? Math.PI : 0);
      const dir = nearNorth ? 1 : (nearSouth ? -1 : 1);
      const tex = exTex(ex.name, ex.type);
      const w = ex.w || 1.1, d = ex.d || 0.6, h = ex.h || 1.0;

      // 落位光圈
      const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(w, d) * 0.5, Math.max(w, d) * 0.5 + 0.06, 36),
        new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(px(ex.x), 0.012, pz(ex.z));
      g.add(ring);

      if (ex.type === 'tv') {
        box(g, w * 0.92, 0.52, d * 0.8, M.dark, ex.x, 0, ex.z - dir * 0.1);
        const p = panelMesh(w * 0.95, h, tex, { ei: 0.9 });
        p.position.set(px(ex.x), 0.52 + h / 2, pz(ex.z + dir * (d * 0.42)));
        p.rotation.y = ry;
        g.add(p);
      } else if (ex.type === 'panel') {
        box(g, w, h, 0.12, M.dark, ex.x, 0.15, ex.z);
        const p = panelMesh(w * 0.94, h * 0.9, tex, { ei: 0.75 });
        p.position.set(px(ex.x), 0.15 + h / 2, pz(ex.z + dir * 0.075));
        p.rotation.y = ry;
        g.add(p);
      } else if (ex.type === 'case') {
        box(g, w, 0.30, d, M.dark, ex.x, 0, ex.z);
        box(g, w * 0.94, Math.min(h, 1.5), d * 0.94, M.glass, ex.x, 0.30, ex.z);
        box(g, w * 0.86, 0.03, d * 0.86, M.cove, ex.x, 0.32, ex.z);
        const p = panelMesh(w * 0.62, 0.16, tex, { ei: 0.45 });
        p.position.set(px(ex.x), 0.10, pz(ex.z + dir * (d / 2 + 0.07)));
        p.rotation.y = ry;
        g.add(p);
      } else if (ex.type === 'acrylic') {
        box(g, w, 0.12, d * 0.5, M.metal, ex.x, 0, ex.z);
        const p = panelMesh(w * 0.9, h * 0.85, tex, { ei: 0.35 });
        p.position.set(px(ex.x), 0.12 + h * 0.45, pz(ex.z));
        p.rotation.y = ry;
        const mat2 = p.material; mat2.transparent = true; mat2.opacity = 0.86;
        g.add(p);
      } else if (ex.type === 'kiosk') {
        kiosk(g, ex.x, ex.z, w, 0.62, d, ex.name, tex);
      } else if (ex.type === 'sandbox') {
        box(g, w, 0.62, d, M.wood, ex.x, 0, ex.z);
        box(g, w * 0.9, 0.06, d * 0.86, std(0xC9BE9A, { rough: 0.95 }), ex.x, 0.62, ex.z);
        for (let i = 0; i < 4; i++) {
          const bx = ex.x + (i % 2 ? 0.28 : -0.26) * w * 0.5;
          const bz = ex.z + (i < 2 ? -0.18 : 0.2) * d * 0.5;
          box(g, 0.26, 0.14 + i * 0.03, 0.26, i % 2 ? M.greenDim : M.cream, bx, 0.68, bz);
        }
        const p = panelMesh(w * 0.5, 0.18, tex, { ei: 0.5 });
        p.position.set(px(ex.x), 0.34, pz(ex.z + d / 2 + 0.02));
        p.rotation.y = Math.PI;
        g.add(p);
      } else {
        box(g, w, 0.9, d, M.dark, ex.x, 0, ex.z);
        const p = panelMesh(w * 0.9, 0.5, tex, { ei: 0.6 });
        p.position.set(px(ex.x), 1.18, pz(ex.z));
        p.rotation.y = ry;
        g.add(p);
      }
    });
    return g;
  }

  const KIND = {
    brand: zoneBrand, timeline: zoneTimeline, core: zoneCore, product: zoneProduct,
    embodied: zoneEmbodied, sandbox: zoneSandbox, screen: zoneScreen, lounge: zoneLounge
  };

  /* ---------------- 动线 ---------------- */
  function buildRoute() {
    const g = new THREE.Group();
    const pts = S.route.map(function (p) { return new THREE.Vector3(px(p[0]), 0.022, pz(p[1])); });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 320, 0.035, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.75 })
    );
    g.add(tube);
    // 站点光圈
    S.stations.forEach(function (st, i) {
      const r = 0.42;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.72, r, 36),
        new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(px(st.cam[0]), 0.024, pz(st.cam[1]));
      g.add(ring);
      void i;
    });
    return g;
  }

  /* ---------------- 分区标签 ---------------- */
  function makeLabel(text, sub) {
    const tex = texCanvas(512, 160, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(6,17,13,0.82)'; roundRect(g, 0, 0, w, h, 18); g.fill();
      g.strokeStyle = 'rgba(126,217,87,0.75)'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#7ED957'; g.font = 'bold 62px "PingFang SC",sans-serif';
      g.fillText(text, 28, 74);
      g.fillStyle = 'rgba(255,255,255,0.62)'; g.font = '30px Helvetica,Arial,sans-serif';
      g.fillText(sub, 30, 124);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.05, 0.64, 1);
    return sp;
  }

  function buildLabels() {
    const g = new THREE.Group();
    S.zones.forEach(function (z) {
      const sp = makeLabel(z.no, z.name.split(' · ')[0]);
      sp.position.set(px((z.x1 + z.x2) / 2), 2.72, pz(z.z1 + 0.9));
      g.add(sp);
      labels.push(sp);
    });
    return g;
  }

  /* ---------------- 灯光 ---------------- */
  function buildLights(scene) {
    const g = new THREE.Group();
    g.add(new THREE.HemisphereLight(0xCFE8DC, 0x0A1512, 0.55));
    g.add(new THREE.AmbientLight(0x223330, 0.6));

    // 主光（模拟天光斜射）
    const d = new THREE.DirectionalLight(0xFFF6E6, 0.85);
    d.position.set(-12, 16, -10);
    d.castShadow = true;
    d.shadow.mapSize.set(2048, 2048);
    d.shadow.camera.left = -20; d.shadow.camera.right = 20;
    d.shadow.camera.top = 14; d.shadow.camera.bottom = -14;
    d.shadow.camera.far = 60;
    d.shadow.bias = -0.0006;
    g.add(d);

    // 分区重点照明（只对少数区域开阴影，控制开销）
    S.zones.forEach(function (z, i) {
      const p = new THREE.PointLight(0xFFF2DA, 0.55, 9, 2);
      p.position.set(px((z.x1 + z.x2) / 2), CEIL - 0.25, pz((z.z1 + z.z2) / 2));
      if (i % 2 === 0) {
        p.castShadow = true;
        p.shadow.mapSize.set(1024, 1024);
        p.shadow.bias = -0.002;
      }
      g.add(p);
    });
    // 灯带补光
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xE9FFF2, 0.35, 14, 2);
      l.position.set(px(W * (0.2 + i * 0.3)), CEIL - 0.1, pz(D / 2));
      g.add(l);
    }
    scene.add(g);
    return g;
  }

  /* ---------------- 组装 ---------------- */
  /* ---------------- 室外环境（透过幕墙可见，避免窗外一片黑） ---------------- */
  function buildExterior() {
    const g = new THREE.Group();
    const cx0 = px(W / 2), cz0 = pz(D / 2);
    // 室外场地
    plate(g, 240, 240, std(0x0E1714, { rough: 1.0 }), cx0, -0.07, cz0, -Math.PI / 2);
    // 远处楼群（夜景点窗）
    const cityTex = texCanvas(128, 256, function (c, w, h) {
      c.fillStyle = '#0A1210'; c.fillRect(0, 0, w, h);
      for (let y = 6; y < h - 10; y += 14) {
        for (let x = 6; x < w - 10; x += 12) {
          if (Math.random() < 0.40) {
            c.fillStyle = Math.random() < 0.28 ? 'rgba(255,214,150,0.85)' : 'rgba(148,203,188,0.5)';
            c.fillRect(x, y, 6, 7);
          }
        }
      }
    }, { repeat: [3, 5] });
    const cityMat = new THREE.MeshStandardMaterial({
      map: cityTex, emissive: 0xffffff, emissiveMap: cityTex,
      emissiveIntensity: 0.55, roughness: 0.9, metalness: 0.05
    });
    const spots = [
      [-17, -11, 10, 9], [-28, -15, 14, 11], [-13, -25, 12, 14], [-31, -29, 18, 13],
      [-21, -41, 22, 16], [7, -31, 11, 10], [21, -37, 16, 12], [37, -27, 13, 9],
      [-38, 5, 10, 12], [-45, 21, 16, 14], [-17, 30, 12, 9], [15, 34, 18, 11], [33, 26, 14, 10]
    ];
    spots.forEach(function (s) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(s[2], s[3], s[2] * 0.8), cityMat);
      b.position.set(cx0 + s[0], s[3] / 2 - 0.1, cz0 + s[1]);
      g.add(b);
    });
    return g;
  }

  function build(scene) {
    initMaterials();
    root = new THREE.Group();
    scene.add(root);

    hall = new THREE.Group();
    root.add(hall);

    hall.add(buildFloor());

    const arch = buildArchitecture();
    wallG = arch.arch; hall.add(wallG);
    ceilG = arch.ceil; root.add(ceilG); southG = arch.wallSouth;

    columnG = buildColumns(); hall.add(columnG);
    hall.add(buildEntrance());

    furnG = buildExhibits();
    hall.add(furnG);

    routeG = buildRoute(); hall.add(routeG);
    labelG = buildLabels(); root.add(labelG);

    buildLights(scene);

    return {
      root: root,
      hall: hall,
      labels: labels,
      setCeil: function (v) { ceilUserOn = v; ceilG.visible = v && !cutOn; },
      setRoute: function (v) { routeG.visible = v; },
      setFurn: function (v) { furnG.visible = v; },
      setLabels: function (v) { labelOn = v; labelG.visible = v; },
      isLabelOn: function () { return labelOn; },
      setCut: function (on) {
        cutOn = !!on;
        if (southG) southG.visible = !cutOn;
        ceilG.visible = ceilUserOn && !cutOn;
      }
    };
  }

  return { build: build };
})();
