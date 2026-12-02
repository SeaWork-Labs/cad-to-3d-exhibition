/* ===========================================================
   scene.js — 三维展厅场景构建
   展厅 28550 × 16500 × 3600，坐标原点在西北角，Y 向上
   =========================================================== */
window.HallScene = (function () {
  const S = window.SHOWROOM;
  const W = S.W, D = S.D, H = S.H, CEIL = S.CEIL;

  let root, hall, ceilGroup, ceilPanel, nearGroup, furnGroup, routeGroup, columnGroup;
  const dynamic = [];          // 需要每帧更新的对象 {obj, fn}
  const glowMats = [];
  const hotspots = [];

  /* ---------------- 基础工具 ---------------- */
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  function add(parent, mesh) { parent.add(mesh); return mesh; }

  function box(w, h, d, mat, x, yBase, z, ry) {
    const m = new THREE.Mesh(boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, yBase + h / 2, z);
    if (ry) m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function plate(w, h, mat, x, y, z, rx, ry) {
    const m = new THREE.Mesh(planeGeo, mat);
    m.scale.set(w, h, 1);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    m.receiveShadow = true;
    return m;
  }
  function cyl(rt, rb, h, seg, mat, x, yBase, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, yBase + h / 2, z);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  /* ---------------- 材质 ---------------- */
  const C = {
    wall: 0xF2EFE7, wallCool: 0xE8EBE6, deep: 0x0B3B2A, green: 0x38C15A,
    greenL: 0x7ED957, metal: 0x9AA5A0, dark: 0x232B27, wood: 0xC2A173,
    cream: 0xE6DFD0, white: 0xFAFAF7
  };

  function std(color, opt) {
    const m = new THREE.MeshStandardMaterial(Object.assign({
      color: 0xffffff, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.32
    }, opt || {}));
    m.color.set(color).convertSRGBToLinear();
    return m;
  }
  const MAT = {};
  function initMaterials() {
    MAT.wall = std(0xD4D0C5, { roughness: 0.94 });
    MAT.wallCool = std(0xDFE3DD, { roughness: 0.9 });
    MAT.deep = std(C.deep, { roughness: 0.72 });
    MAT.deepGloss = std(0x0E4735, { roughness: 0.35, metalness: 0.15 });
    MAT.metal = std(C.metal, { roughness: 0.32, metalness: 0.85 });
    MAT.dark = std(C.dark, { roughness: 0.55, metalness: 0.35 });
    MAT.white = std(0xF2F1EC, { roughness: 0.6 });
    MAT.wood = std(C.wood, { roughness: 0.78 });
    MAT.cream = std(C.cream, { roughness: 0.9 });
    MAT.glass = new THREE.MeshPhysicalMaterial({
      color: 0xD8F0E4, transparent: true, opacity: 0.18, roughness: 0.06, envMapIntensity: 1.1,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false
    });
    MAT.glassClear = new THREE.MeshPhysicalMaterial({
      color: 0xEAF6F0, transparent: true, opacity: 0.1, roughness: 0.03, envMapIntensity: 1.1,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false
    });
    MAT.glowG = new THREE.MeshBasicMaterial({ color: 0x7ED957 });
    MAT.glowW = new THREE.MeshBasicMaterial({ color: 0xFFF6DF });
    MAT.glowSoft = new THREE.MeshBasicMaterial({ color: 0xBFF3A0, transparent: true, opacity: 0.55 });
    MAT.emerald = new THREE.MeshBasicMaterial({ color: 0x2FBE62 });
    MAT.glowG.toneMapped = false;
    MAT.glowW.toneMapped = false;
    MAT.emerald.toneMapped = false;
    MAT.fabricGreen = std(0x2B6650, { roughness: 0.95 });
    MAT.fabricCream = std(0xD3C6A8, { roughness: 0.95 });
    MAT.fabricGrey = std(0x8D968F, { roughness: 0.95 });
    MAT.floor = std(0x878E82, { roughness: 0.52, metalness: 0.05, envMapIntensity: 0.22 });
    MAT.carpetGreen = std(0x2A6248, { roughness: 0.96, metalness: 0, envMapIntensity: 0.1 });
    MAT.carpetCream = std(0xC9BC9C, { roughness: 0.96, metalness: 0, envMapIntensity: 0.1 });
    MAT.rubber = std(0x4B5350, { roughness: 0.84, metalness: 0.04, envMapIntensity: 0.18 });
    MAT.woodFloor = woodFloorMaterial();
    MAT.stone = std(0xB4B2A7, { roughness: 0.5, metalness: 0.05, envMapIntensity: 0.22 });
    MAT.deepGlass = new THREE.MeshStandardMaterial({ color: 0x0B3B2A, roughness: 0.4, metalness: 0.2 });
  }

  /* ---------------- 程序化纹理 ---------------- */
  function texCanvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  function floorMaterial(base, dot, plain) {
    const t = texCanvas(512, 512, function (g, w, h) {
      g.fillStyle = '#' + (base || 0xE7E9E4).toString(16).padStart(6, '0');
      g.fillRect(0, 0, w, h);
      if (!plain) {
        for (let i = 0; i < 1700; i++) {
          const r = Math.random() * 2.0 + 0.3;
          const c = ['#FFFFFF', '#D7DBD4', '#C3C9C2', '#EDEFE9'][Math.floor(Math.random() * 4)];
          g.globalAlpha = 0.12 + Math.random() * 0.22;
          g.fillStyle = c;
          g.beginPath(); g.arc(Math.random() * w, Math.random() * h, r, 0, 6.283); g.fill();
        }
        g.globalAlpha = 0.5;
        g.strokeStyle = '#D0D5CE'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2);
        g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
        g.globalAlpha = 1;
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(9, 5.5);
    return new THREE.MeshStandardMaterial({ map: t, color: 0xffffff, roughness: plain ? 0.62 : 0.5, metalness: 0.06, envMapIntensity: 0.25 });
  }

  function carpetMaterial(c1, c2) {
    const t = texCanvas(256, 256, function (g, w, h) {
      g.fillStyle = '#' + c1.toString(16).padStart(6, '0'); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) {
        g.globalAlpha = 0.1 + Math.random() * 0.18;
        g.fillStyle = Math.random() > 0.5 ? '#ffffff' : '#' + c2.toString(16).padStart(6, '0');
        g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
      }
      g.globalAlpha = 1;
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 10);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.96, metalness: 0, envMapIntensity: 0.18 });
  }

  function woodFloorMaterial() {
    const t = texCanvas(512, 512, function (g, w, h) {
      g.fillStyle = '#C9A876'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) {
        const y = i * h / 8;
        g.fillStyle = i % 2 ? '#C19C6A' : '#CFB083';
        g.fillRect(0, y, w, h / 8);
        g.strokeStyle = 'rgba(90,64,34,.25)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        for (let k = 0; k < 26; k++) {
          g.strokeStyle = 'rgba(110,80,42,' + (0.05 + Math.random() * 0.08) + ')';
          g.lineWidth = 1;
          g.beginPath();
          const yy = y + Math.random() * h / 8;
          g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 3, w * 0.7, yy - 3, w, yy);
          g.stroke();
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 4);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.3 });
  }

  /* ---------------- 通用展板绘制 ---------------- */
  const FONT = "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";
  function hex(c) { return c; }

  function drawBrand(g, w, h) {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#0C3B2B');
    grd.addColorStop(0.55, '#12523A');
    grd.addColorStop(1, '#0A3325');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);

    // 装饰：同心弧 + 网格
    g.strokeStyle = 'rgba(126,217,87,.16)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w * 0.86, h * 0.5, 90 + i * 58, 0, 6.283); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 56) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 56) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

    g.fillStyle = '#7ED957';
    g.fillRect(96, h * 0.30, 84, 5);
    g.font = '600 26px ' + FONT; g.fillStyle = 'rgba(233,242,236,.72)';
    g.fillText('麦麦科技集团  ·  MAIMAI TECHNOLOGY GROUP', 96, h * 0.30 - 26);

    g.fillStyle = '#FFFFFF';
    g.font = '700 96px ' + FONT;
    g.fillText('AI + 农业', 92, h * 0.55);
    g.fillStyle = '#9BEF6F';
    g.font = '700 96px ' + FONT;
    g.fillText('中国方案', 92, h * 0.55 + 108);

    g.font = '400 24px ' + FONT; g.fillStyle = 'rgba(233,242,236,.6)';
    g.fillText('从田间地头到餐桌的全景图  ·  用科技赋能农业产业与消费', 96, h * 0.86);
  }

  function drawTimeline(g, w, h) {
    g.fillStyle = '#F7F5EE'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0B3B2A';
    g.font = '700 54px ' + FONT;
    g.fillText('从沃土到 AI', 74, 96);
    g.font = '400 22px ' + FONT; g.fillStyle = 'rgba(11,59,42,.5)';
    g.fillText('MAIMAI TECHNOLOGY MILESTONES  ·  2015 — 2026', 74, 136);
    g.fillStyle = '#38C15A'; g.fillRect(74, 158, 90, 4);

    const items = [
      ['2015', '北京成立', '麦麦科技创立'],
      ['2019', '中关村高新', '技术能力成型'],
      ['2021', 'AI 启航', '智慧农业物联网平台'],
      ['2023', '迈智未来', '人工智能子品牌发布'],
      ['2024', '小巨人', '收购罗斯蒙德'],
      ['2025', 'All in AI', 'Pre-A 估值 11 亿'],
      ['2026', '全球布局', '海外分支落地']
    ];
    const x0 = 100, x1 = w - 100;
    const y = h * 0.60;
    g.strokeStyle = '#CFE0D2'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    const step = (x1 - x0) / (items.length - 1);
    items.forEach(function (it, i) {
      const x = x0 + step * i;
      const up = i % 2 === 0;
      g.fillStyle = i >= 4 ? '#38C15A' : '#0B3B2A';
      g.beginPath(); g.arc(x, y, 9, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(56,193,90,.45)'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 18, 0, 6.283); g.stroke();
      const ty = up ? y - 62 : y + 56;
      g.fillStyle = '#38C15A'; g.font = '700 34px ' + FONT;
      g.textAlign = 'center'; g.fillText(it[0], x, ty);
      g.fillStyle = '#0B3B2A'; g.font = '600 22px ' + FONT;
      g.fillText(it[1], x, ty + (up ? -38 : 34));
      g.fillStyle = 'rgba(11,59,42,.45)'; g.font = '400 16px ' + FONT;
      g.fillText(it[2], x, ty + (up ? -14 : 58));
      g.textAlign = 'left';
    });
    g.fillStyle = 'rgba(11,59,42,.35)'; g.font = '400 18px ' + FONT;
    g.fillText('国家级专精特新「小巨人」· 国内唯一「农业 + 人工智能」双赛道企业', 74, h - 42);
  }

  function drawNetwork(g, w, h) {
    g.fillStyle = '#08281D'; g.fillRect(0, 0, w, h);
    // 点阵背景
    g.fillStyle = 'rgba(126,217,87,.10)';
    for (let x = 40; x < w; x += 34) for (let y = 30; y < h; y += 34) { g.fillRect(x, y, 2, 2); }

    g.fillStyle = '#7ED957'; g.font = '500 20px ' + FONT;
    g.fillText('GROUP NETWORK  ·  全国业务布局', 60, 56);
    g.fillStyle = '#FFFFFF'; g.font = '700 46px ' + FONT;
    g.fillText('1 + 4 + 10 + N', 58, 112);

    // 抽象路网
    const cities = [
      ['北京', 0.71, 0.30, '集团总部 · 华北大区', 1],
      ['南京', 0.76, 0.50, '华东大区', 1],
      ['武汉', 0.64, 0.53, '华中大区', 1],
      ['重庆', 0.47, 0.56, '华西南大区', 1],
      ['广州', 0.66, 0.76, '华南', 0],
      ['西安', 0.55, 0.42, '省级公司', 0],
      ['成都', 0.43, 0.50, '省级公司', 0],
      ['长沙', 0.61, 0.62, '省级公司', 0],
      ['南宁', 0.52, 0.80, '省级公司', 0],
      ['东京', 0.92, 0.38, '海外分支', 0]
    ];
    const px = 0.10, py = 0.18, pw = 0.82, ph = 0.72;
    function P(c) { return [w * (px + c[1] * pw), h * (py + c[2] * ph)]; }

    // 连线
    cities.forEach(function (c, i) {
      if (i === 0) return;
      const a = P(cities[0]), b = P(c);
      g.strokeStyle = c[3] === 1 ? 'rgba(126,217,87,.75)' : 'rgba(126,217,87,.25)';
      g.lineWidth = c[3] === 1 ? 2.4 : 1.2;
      g.beginPath(); g.moveTo(a[0], a[1]);
      g.bezierCurveTo(a[0], (a[1] + b[1]) / 2, b[0], (a[1] + b[1]) / 2, b[0], b[1]);
      g.stroke();
    });
    cities.forEach(function (c) {
      const p = P(c);
      const big = c[3] === 1;
      g.fillStyle = big ? 'rgba(126,217,87,.22)' : 'rgba(126,217,87,.12)';
      g.beginPath(); g.arc(p[0], p[1], big ? 22 : 14, 0, 6.283); g.fill();
      g.fillStyle = big ? '#7ED957' : '#B7E9A0';
      g.beginPath(); g.arc(p[0], p[1], big ? 6 : 4, 0, 6.283); g.fill();
      g.fillStyle = big ? '#EDFBE6' : 'rgba(233,242,236,.65)';
      g.font = (big ? '600 20px ' : '400 16px ') + FONT;
      g.fillText(c[0], p[0] + 12, p[1] - 10);
      if (big) {
        g.fillStyle = 'rgba(126,217,87,.7)'; g.font = '400 14px ' + FONT;
        g.fillText(c[2], p[0] + 12, p[1] + 10);
      }
    });

    // 底部数据
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '400 18px ' + FONT;
    g.fillText('170+ 中国 500 强客户   ·   190+ 数字农场   ·   总产能超 100 亿元', 60, h - 40);
    g.fillStyle = 'rgba(126,217,87,.55)'; g.font = '400 14px ' + FONT;
    g.textAlign = 'right';
    g.fillText('2 个海外分支机构 ｜ 10+ 省级公司', w - 50, h - 40);
    g.textAlign = 'left';
  }

  function drawCore(g, w, h) {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#0E4433'); grd.addColorStop(1, '#07251B');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);

    g.fillStyle = '#7ED957'; g.font = '500 20px ' + FONT;
    g.fillText('CORE TECHNOLOGY  ·  作物生长大模型矩阵', 60, 56);
    g.fillStyle = '#FFFFFF'; g.font = '700 52px ' + FONT;
    g.fillText('全自研融合模型 + 多源异构数据体系', 58, 120);

    const cards = [
      ['机理模型', '量化环境条件与\n作物生理特性关系', '#8FE07A'],
      ['遥感模型', '大空间尺度\n生长监测', '#7ED957'],
      ['图像识别', '作物表型\n鉴定 · 识别', '#5FCE7B'],
      ['融合大模型', '算法融合\n赋能应用支持', '#38C15A']
    ];
    const cw = (w - 200) / 4;
    cards.forEach(function (c, i) {
      const x = 70 + i * (cw + 20), y = 170, ch = 220;
      g.fillStyle = 'rgba(255,255,255,.06)';
      roundRect(g, x, y, cw, ch, 10); g.fill();
      g.strokeStyle = 'rgba(126,217,87,.3)'; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = c[2]; g.fillRect(x, y, cw, 4);
      g.fillStyle = '#FFFFFF'; g.font = '600 26px ' + FONT;
      g.fillText(c[0], x + 20, y + 52);
      g.fillStyle = 'rgba(233,242,236,.6)'; g.font = '400 18px ' + FONT;
      c[1].split('\n').forEach(function (ln, k) { g.fillText(ln, x + 20, y + 92 + k * 28); });
    });

    const nums = [['20+', '作物大品类'], ['300+', '作物小品类'], ['2000+', '垂直场景模型'], ['270+', '研发团队']];
    nums.forEach(function (n, i) {
      const x = 70 + i * ((w - 140) / 4);
      g.fillStyle = '#9BEF6F'; g.font = '700 44px ' + FONT;
      g.fillText(n[0], x, h - 78);
      g.fillStyle = 'rgba(233,242,236,.55)'; g.font = '400 17px ' + FONT;
      g.fillText(n[1], x, h - 48);
    });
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

  function drawProduct(g, w, h, which) {
    const isMo = which === 'mo';
    g.fillStyle = isMo ? '#0A2E22' : '#082A20';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(126,217,87,.08)';
    for (let i = 0; i < 600; i++) {
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.fillStyle = '#7ED957'; g.font = '500 18px ' + FONT;
    g.fillText(isMo ? 'PRODUCT 01  ·  企业级大模型应用平台' : 'PRODUCT 02  ·  视觉感知与训推一体', 50, 46);
    g.fillStyle = '#FFFFFF'; g.font = '700 42px ' + FONT;
    g.fillText(isMo ? '迈智模' : '迈智眸', 48, 100);
    g.fillStyle = '#9BEF6F'; g.font = '400 17px ' + FONT;
    g.fillText(isMo ? 'MAIZHIMO · LLM APPLICATION PLATFORM' : 'MAIZHIMOU · VISION AI PLATFORM', 50, 128);

    const layers = isMo
      ? [['应用层', '智能问答 / 写作 / 问数 / 纪要'], ['平台层', '低代码编排 · RAG · 知识库 · MCP'], ['模型层', '通义千问 · DeepSeek · 文心 · 豆包'], ['算力层', '昇腾 · 海光 DCU · 沐曦 · 英伟达']]
      : [['应用层', '安全生产 / 产线检测 / 智慧农业'], ['平台层', '数据标注 · 训练 · 评测 · 部署'], ['模型层', '视觉大模型 + 小模型协同推理'], ['接入层', '视觉网关 · AIOT 一体机 · 网关']];
    layers.forEach(function (l, i) {
      const y = 172 + i * 86;
      g.fillStyle = 'rgba(255,255,255,' + (0.05 + i * 0.015) + ')';
      roundRect(g, 48, y, w - 96, 68, 8); g.fill();
      g.strokeStyle = 'rgba(126,217,87,.22)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#9BEF6F'; g.font = '600 19px ' + FONT;
      g.fillText(l[0], 68, y + 29);
      g.fillStyle = 'rgba(233,242,236,.65)'; g.font = '400 16px ' + FONT;
      g.fillText(l[1], 68, y + 53);
    });
    g.fillStyle = 'rgba(126,217,87,.5)'; g.font = '400 14px ' + FONT;
    g.fillText(isMo ? '五位一体 · 三端齐发 · 信创适配' : '2+N+N 场景 · 数据回流闭环 · 国产算力', 50, h - 26);
  }

  function drawEmbodied(g, w, h) {
    g.fillStyle = '#071E17'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(126,217,87,.07)';
    for (let x = 0; x < w; x += 40) { g.fillRect(x, 0, 1, h); }
    for (let y = 0; y < h; y += 40) { g.fillRect(0, y, w, 1); }

    g.fillStyle = '#7ED957'; g.font = '500 20px ' + FONT;
    g.fillText('EMBODIED AI  ·  TRAINING CENTER', 60, 56);
    g.fillStyle = '#FFFFFF'; g.font = '700 50px ' + FONT;
    g.fillText('具身智能训练中心', 58, 118);
    g.fillStyle = 'rgba(233,242,236,.55)'; g.font = '400 19px ' + FONT;
    g.fillText('数据采集 → 标注 → 训练 → 场景验证 → 数据回流', 60, 158);

    const steps = ['数据采集', '标注', '训推一体', '场景验证', '回流迭代'];
    const bx = 70, by = 200, bw = (w - 260) / 5;
    steps.forEach(function (s, i) {
      const x = bx + i * (bw + 26);
      g.fillStyle = i === 2 ? 'rgba(126,217,87,.22)' : 'rgba(255,255,255,.06)';
      roundRect(g, x, by, bw, 110, 9); g.fill();
      g.strokeStyle = i === 2 ? '#7ED957' : 'rgba(126,217,87,.25)';
      g.lineWidth = i === 2 ? 2 : 1; g.stroke();
      g.fillStyle = '#9BEF6F'; g.font = '700 30px ' + FONT;
      g.fillText('0' + (i + 1), x + 18, by + 44);
      g.fillStyle = '#FFFFFF'; g.font = '500 18px ' + FONT;
      g.fillText(s, x + 18, by + 82);
      if (i < 4) {
        g.strokeStyle = 'rgba(126,217,87,.5)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x + bw + 4, by + 55); g.lineTo(x + bw + 22, by + 55); g.stroke();
        g.beginPath(); g.moveTo(x + bw + 16, by + 50); g.lineTo(x + bw + 22, by + 55); g.lineTo(x + bw + 16, by + 60); g.stroke();
      }
    });

    g.fillStyle = 'rgba(233,242,236,.4)'; g.font = '400 16px ' + FONT;
    g.fillText('人形机器人 · 协作机械臂 · 遥操作与动捕 · 多模态数据', 60, h - 34);
  }

  function drawSandbox(g, w, h) {
    g.fillStyle = '#0C2F24'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7ED957'; g.font = '500 18px ' + FONT;
    g.fillText('CASE SANDBOX  ·  数字沙盘联动', 46, 44);
    g.fillStyle = '#FFFFFF'; g.font = '700 40px ' + FONT;
    g.fillText('三大业务场景', 44, 94);

    const cards = [
      ['01', '华中智慧农业小镇', '荆楚科创城 · 140 余亩', '「一镇一馆两平台」· 十万级洁净植物工厂'],
      ['02', '宁夏葡萄 AI 大模型', '国内首个葡萄种植场景大模型', '水肥精准决策 · 减少化肥与人工'],
      ['03', '港口安全生产平台', '罗斯蒙德 · AI 视觉 + 大模型', '人 / 车 / 货 / 场 全域安全管控']
    ];
    cards.forEach(function (c, i) {
      const x = 44 + i * ((w - 88) / 3), y = 122, cw = (w - 128) / 3, ch = h - 172;
      g.fillStyle = 'rgba(255,255,255,.06)';
      roundRect(g, x, y, cw, ch, 10); g.fill();
      g.strokeStyle = 'rgba(126,217,87,.28)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#7ED957'; g.font = '700 24px ' + FONT;
      g.fillText(c[0], x + 18, y + 38);
      g.fillStyle = '#FFFFFF'; g.font = '600 19px ' + FONT;
      g.fillText(c[1], x + 18, y + 74);
      g.fillStyle = 'rgba(233,242,236,.55)'; g.font = '400 14px ' + FONT;
      g.fillText(c[2], x + 18, y + 102);
      g.fillStyle = 'rgba(155,239,111,.8)'; g.font = '400 13px ' + FONT;
      wrapText(g, c[3], x + 18, y + 130, cw - 36, 20);
    });
  }
  function wrapText(g, text, x, y, maxW, lh) {
    let line = '', yy = y;
    for (let i = 0; i < text.length; i++) {
      const t = line + text[i];
      if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = text[i]; yy += lh; }
      else line = t;
    }
    g.fillText(line, x, yy);
  }

  function drawRosmond(g, w, h) {
    g.fillStyle = '#F6F4EC'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#38C15A'; g.fillRect(0, 0, w, 6);

    g.fillStyle = 'rgba(11,59,42,.55)'; g.font = '500 18px ' + FONT;
    g.fillText('GROUP STRUCTURE  ·  集团关系', 54, 62);
    g.fillStyle = '#0B3B2A'; g.font = '700 40px ' + FONT;
    g.fillText('麦麦科技集团 · 人工智能事业群', 52, 112);

    // 集团节点
    const cx = w / 2;
    g.fillStyle = '#0B3B2A';
    roundRect(g, cx - 190, 146, 380, 74, 8); g.fill();
    g.fillStyle = '#9BEF6F'; g.font = '600 22px ' + FONT; g.textAlign = 'center';
    g.fillText('麦麦科技集团（北京总部）', cx, 180);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '400 13px ' + FONT;
    g.fillText('资本赋能  ·  生态资源  ·  战略支持', cx, 204);
    g.textAlign = 'left';

    // 连接线
    const nodes = [
      ['农业科技事业群', '作物生长大模型', false],
      ['人工智能事业群', '南京罗斯蒙德（AI 能力中枢）', true],
      ['农业消费事业群', '品牌与供应链', false]
    ];
    const ny = 300;
    nodes.forEach(function (n, i) {
      const x = 60 + i * ((w - 120) / 3);
      const nx = x + (w - 120) / 6;
      g.strokeStyle = n[2] ? '#38C15A' : 'rgba(11,59,42,.22)';
      g.lineWidth = n[2] ? 3 : 1.4;
      g.beginPath(); g.moveTo(cx, 220); g.lineTo(cx, 250); g.lineTo(nx, 250); g.lineTo(nx, ny); g.stroke();
      const bw = (w - 160) / 3, bh = 104;
      g.fillStyle = n[2] ? '#0B3B2A' : '#FFFFFF';
      roundRect(g, nx - bw / 2, ny, bw, bh, 8); g.fill();
      g.strokeStyle = n[2] ? '#38C15A' : 'rgba(11,59,42,.15)'; g.lineWidth = n[2] ? 2 : 1; g.stroke();
      g.fillStyle = n[2] ? '#FFFFFF' : '#0B3B2A'; g.font = '600 19px ' + FONT; g.textAlign = 'center';
      g.fillText(n[0], nx, ny + 40);
      g.fillStyle = n[2] ? 'rgba(155,239,111,.9)' : 'rgba(11,59,42,.5)'; g.font = '400 14px ' + FONT;
      g.fillText(n[1], nx, ny + 70);
      g.textAlign = 'left';
    });

    // 底部数据
    g.fillStyle = 'rgba(11,59,42,.4)'; g.font = '400 15px ' + FONT;
    g.fillText('140+ 员工  ·  100+ 研发（70%）  ·  60%+ 央国企客户  ·  近三年复合增长率 287%', 54, h - 34);
    g.fillStyle = '#38C15A'; g.font = '600 15px ' + FONT;
    g.textAlign = 'right'; g.fillText('2024.12 全资收购并入', w - 54, h - 34); g.textAlign = 'left';
  }

  function drawEco(g, w, h) {
    g.fillStyle = '#F5F2E9'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0B3B2A'; g.font = '700 36px ' + FONT;
    g.fillText('从田间地头到餐桌', 54, 78);
    g.fillStyle = 'rgba(11,59,42,.5)'; g.font = '400 16px ' + FONT;
    g.fillText('ECOSYSTEM PARTNERS  ·  生态协同，共筑发展基石', 54, 110);
    g.fillStyle = '#38C15A'; g.fillRect(54, 128, 74, 4);
    const names = ['海光 · 光合组织', '百度', '华为', '蚂蚁集团', '中国农业大学', '中国农业科学院',
      '中国信通院', '深开鸿', '中信农业', '中投控股', '中国系统', '腾讯云'];
    names.forEach(function (n, i) {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 54 + col * ((w - 130) / 4), y = 176 + row * 82;
      g.fillStyle = '#FFFFFF';
      roundRect(g, x, y, (w - 160) / 4, 62, 6); g.fill();
      g.strokeStyle = 'rgba(11,59,42,.1)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#0B3B2A'; g.font = '500 15px ' + FONT;
      g.fillText(n, x + 16, y + 37);
    });
    g.fillStyle = 'rgba(11,59,42,.35)'; g.font = '400 14px ' + FONT;
    g.fillText('赋能产业升级 · 构建美好生活   |   成为全球农业 AI 解决方案领航者', 54, h - 30);
  }

  function drawServe(g, w, h) {
    g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7ED957'; g.font = '500 17px ' + FONT;
    g.fillText('AI 全生命周期服务能力', 44, 42);
    g.fillStyle = '#FFFFFF'; g.font = '700 32px ' + FONT;
    g.fillText('咨询 → 产品 → 定开 → 运营', 42, 86);
    const items = [
      ['01', '标准产品', '迈智模 · 迈智眸'],
      ['02', '定开服务', '场景定制 · 系统集成'],
      ['03', '平台运营', '训练中心 · 数据回流'],
      ['04', '生态协同', '国产算力 · 产学研']
    ];
    items.forEach(function (it, i) {
      const y = 118 + i * 52;
      g.fillStyle = 'rgba(255,255,255,.06)';
      roundRect(g, 40, y, w - 80, 42, 6); g.fill();
      g.fillStyle = '#7ED957'; g.font = '600 15px ' + FONT;
      g.fillText(it[0], 54, y + 27);
      g.fillStyle = '#FFFFFF'; g.font = '500 16px ' + FONT;
      g.fillText(it[1], 90, y + 27);
      g.fillStyle = 'rgba(233,242,236,.5)'; g.font = '400 13px ' + FONT;
      g.fillText(it[2], 178, y + 27);
    });
  }

  /* ---------------- 屏幕 / 灯箱 ---------------- */
  function makeScreen(w, h, texture, opt) {
    opt = opt || {};
    const grp = new THREE.Group();
    const depth = opt.depth || 0.09;
    const frame = box(w + 0.09, h + 0.09, depth, MAT.dark, 0, 0, 0);
    frame.position.set(0, h / 2, -depth / 2);
    grp.add(frame);
    const screenMat = new THREE.MeshBasicMaterial({ map: texture });
    screenMat.toneMapped = false;
    const screen = new THREE.Mesh(planeGeo, screenMat);
    screen.scale.set(w, h, 1);
    screen.position.set(0, h / 2, 0.005);
    grp.add(screen);
    if (opt.glow !== false) {
      const gl = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({
        color: 0x7ED957, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      gl.scale.set(w * 1.05, h * 1.06, 1);
      gl.position.set(0, h / 2, -depth - 0.02);
      grp.add(gl);
    }
    return grp;
  }

  function makeLightbox(w, h, texture, opt) {
    opt = opt || {};
    const grp = new THREE.Group();
    const back = box(w + 0.07, h + 0.07, opt.depth || 0.07, MAT.cream, 0, 0, 0);
    back.position.set(0, h / 2, -(opt.depth || 0.07) / 2 - 0.01);
    grp.add(back);
    const faceMat = new THREE.MeshBasicMaterial({ map: texture });
    faceMat.toneMapped = false;
    const face = new THREE.Mesh(planeGeo, faceMat);
    face.scale.set(w, h, 1);
    face.position.set(0, h / 2, 0.005);
    grp.add(face);
    return grp;
  }

  /* ---------------- 家具 ---------------- */
  function chair(x, z, ry, colorMat) {
    const g = new THREE.Group();
    const mat = colorMat || MAT.fabricGrey;
    g.add(box(0.5, 0.06, 0.48, mat, 0, 0.44, 0));
    g.add(box(0.5, 0.52, 0.07, mat, 0, 0.48, -0.22));
    const legG = MAT.dark;
    [-0.2, 0.2].forEach(function (dx) {
      [-0.19, 0.19].forEach(function (dz) {
        g.add(box(0.04, 0.44, 0.04, legG, dx, 0, dz));
      });
    });
    g.position.set(x, 0, z);
    g.rotation.y = ry || 0;
    return g;
  }

  function sofa(x, z, w, ry, mat) {
    const g = new THREE.Group();
    mat = mat || MAT.fabricCream;
    g.add(box(w, 0.36, 0.85, mat, 0, 0.14, 0));
    g.add(box(w, 0.52, 0.18, mat, 0, 0.5, -0.34));
    g.add(box(0.16, 0.46, 0.85, mat, -w / 2 + 0.08, 0.5, 0));
    g.add(box(0.16, 0.46, 0.85, mat, w / 2 - 0.08, 0.5, 0));
    // 靠垫
    for (let i = 0; i < Math.max(2, Math.round(w / 0.8)); i++) {
      const cx = -w / 2 + 0.35 + i * ((w - 0.7) / Math.max(1, Math.round(w / 0.8) - 1));
      g.add(box(0.55, 0.34, 0.12, MAT.cream, cx, 0.52, -0.26));
    }
    g.position.set(x, 0, z);
    g.rotation.y = ry || 0;
    return g;
  }

  function plant(x, z, s) {
    s = s || 1;
    const g = new THREE.Group();
    g.add(cyl(0.19 * s, 0.15 * s, 0.42 * s, 14, MAT.white, 0, 0, 0));
    const trunk = cyl(0.04 * s, 0.05 * s, 0.55 * s, 6, MAT.wood, 0, 0.4 * s, 0);
    g.add(trunk);
    const leafMat = std(0x2F7A4C, { roughness: 0.85 });
    const lg = new THREE.SphereGeometry(0.3 * s, 9, 7);
    [[0, 1.0, 0], [0.2, 0.86, 0.1], [-0.19, 0.88, -0.08], [0.05, 1.22, -0.12], [-0.12, 1.16, 0.14]].forEach(function (p) {
      const m = new THREE.Mesh(lg, leafMat);
      m.position.set(p[0] * s, p[1] * s, p[2] * s);
      m.scale.set(1, 0.82, 1);
      m.castShadow = true;
      g.add(m);
    });
    g.position.set(x, 0, z);
    return g;
  }

  function table(x, z, w, d, h, mat) {
    const g = new THREE.Group();
    g.add(box(w, 0.06, d, mat || MAT.wood, 0, (h || 0.42) - 0.06, 0));
    const legM = MAT.metal;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
      g.add(box(0.04, (h || 0.42) - 0.06, 0.04, legM, s[0] * (w / 2 - 0.07), 0, s[1] * (d / 2 - 0.07)));
    });
    g.position.set(x, 0, z);
    return g;
  }

  /* =========================================================
     构建：建筑
     ========================================================= */
  function buildArchitecture() {
    // ---- 地面 ----
    const floor = plate(W, D, MAT.floor, W / 2, 0, D / 2, -Math.PI / 2);
    hall.add(floor);

    // 分区地面
    function zoneFloor(x1, z1, x2, z2, mat, y) {
      const p = plate(x2 - x1, z2 - z1, mat, (x1 + x2) / 2, y || 0.008, (z1 + z2) / 2, -Math.PI / 2);
      p.material.polygonOffset = true;
      p.material.polygonOffsetFactor = -2;
      p.receiveShadow = true;
      hall.add(p);
    }
    zoneFloor(2.40, 9.70, 10.70, 16.30, MAT.carpetGreen);
    zoneFloor(10.90, 13.10, 17.50, 16.30, MAT.stone);
    zoneFloor(24.50, 7.15, 27.85, 10.25, MAT.woodFloor);
    zoneFloor(18.40, 0.40, 27.90, 5.60, MAT.rubber);
    zoneFloor(17.70, 11.50, 24.00, 16.30, MAT.carpetCream);
    zoneFloor(24.20, 11.50, 28.15, 16.30, MAT.stone);

    // 具身智能区安全黄线
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xE0B45C });
    for (let i = 0; i < 2; i++) {
      const w = i ? 0.05 : 0.1;
      hall.add(box(19.55 - 18.9, 0.012, w, lineMat, (18.9 + 19.55) / 2, 0.012, 5.35 - i * 0.22));
    }
    // 边界虚线
    for (let x = 19.0; x < 27.6; x += 0.9) {
      hall.add(box(0.55, 0.012, 0.06, lineMat, x, 0.012, 5.45));
    }

    // ---- 墙体 ----
    const wallT = 0.24;
    // 北墙：下部实体 + 上部高窗带
    const winH = 0.9, winY = 2.45;
    hall.add(box(W, winY, wallT, MAT.wall, W / 2, 0, 0.12));
    hall.add(box(W, H - winY - winH, wallT, MAT.wall, W / 2, winY + winH, 0.12));
    // 高窗
    for (let x = 0.4; x < W - 0.3; x += 2.35) {
      const ww = Math.min(2.1, W - 0.4 - x);
      if (ww < 0.4) break;
      hall.add(box(ww, winH, 0.06, MAT.glassClear, x + ww / 2, winY, 0.12));
      hall.add(box(0.07, winH, 0.1, MAT.dark, x, winY, 0.12));
    }
    hall.add(box(W, 0.05, 0.1, MAT.dark, W / 2, winY, 0.12));
    hall.add(box(W, 0.05, 0.1, MAT.dark, W / 2, winY + winH, 0.12));

    // 南墙（入口门洞 x 12.30—14.60）— 剖切时隐藏，保留 220mm 墙基
    nearGroup.add(box(12.30, H, wallT, MAT.wall, 12.30 / 2, 0, D - 0.12));
    nearGroup.add(box(W - 14.60, H, wallT, MAT.wall, 14.60 + (W - 14.60) / 2, 0, D - 0.12));
    nearGroup.add(box(14.60 - 12.30, H - 2.62, wallT, MAT.wall, (12.30 + 14.60) / 2, 2.62, D - 0.12));
    hall.add(box(12.30, 0.22, wallT + 0.02, MAT.wall, 12.30 / 2, 0, D - 0.12));
    hall.add(box(W - 14.60, 0.22, wallT + 0.02, MAT.wall, 14.60 + (W - 14.60) / 2, 0, D - 0.12));

    // 西墙（剖切时隐藏，保留墙基） / 东墙
    nearGroup.add(box(wallT, H, D, MAT.wall, 0.12, 0, D / 2));
    hall.add(box(wallT, 0.22, D, MAT.wall, 0.12, 0, D / 2));
    hall.add(box(wallT, H, D, MAT.wall, W - 0.12, 0, D / 2));

    // 左下建筑凹口（茶水/设备间）
    hall.add(box(0.18, H, 6.2, MAT.wall, 2.05, 0, 13.4));
    hall.add(box(2.0, H, 0.18, MAT.wall, 1.02, 0, 10.28));
    // 设备间门
    hall.add(box(0.9, 2.1, 0.06, MAT.wood, 1.4, 0, 10.36));

    // 墙顶压顶 + 洗墙灯带
    hall.add(box(W, 0.07, 0.05, MAT.dark, W / 2, H - 0.08, 0.30));
    hall.add(box(0.05, 0.07, D, MAT.dark, W - 0.30, H - 0.08, D / 2));
    hall.add(box(0.05, 0.07, D, MAT.dark, 0.30, H - 0.08, D / 2));
    hall.add(box(W - 1.2, 0.05, 0.03, MAT.glowSoft, W / 2, 3.22, 0.30));
    hall.add(box(0.03, 0.05, D - 1.2, MAT.glowSoft, W - 0.30, 3.22, D / 2));
    hall.add(box(0.03, 0.05, D - 1.2, MAT.glowSoft, 0.30, 3.22, D / 2));

    // 踢脚线（深灰）沿外墙
    const skirtMat = MAT.dark;
    hall.add(box(W - 0.5, 0.09, 0.03, skirtMat, W / 2, 0, 0.3));
    hall.add(box(12.2, 0.09, 0.03, skirtMat, 6.15, 0, D - 0.3));
    hall.add(box(W - 14.8, 0.09, 0.03, skirtMat, 14.7 + (W - 14.8) / 2, 0, D - 0.3));
    hall.add(box(0.03, 0.09, D - 0.5, skirtMat, 0.3, 0, D / 2));
    hall.add(box(0.03, 0.09, D - 0.5, skirtMat, W - 0.3, 0, D / 2));

    // ---- 结构柱 ----
    columnGroup = new THREE.Group();
    hall.add(columnGroup);
    S.columns.forEach(function (c, idx) {
      const h = CEIL;
      columnGroup.add(box(c.w, h, c.d, MAT.white, c.x, 0, c.z));
      // 绿色竖向灯带
      columnGroup.add(box(0.05, 2.1, 0.02, MAT.glowG, c.x + c.w / 2 + 0.012, 0.55, c.z));
      columnGroup.add(box(0.02, 2.1, 0.05, MAT.glowG, c.x, 0.55, c.z + c.d / 2 + 0.012));
      // 柱底
      columnGroup.add(box(c.w + 0.06, 0.12, c.d + 0.06, MAT.dark, c.x, 0, c.z));
      // 柱顶标识
      columnGroup.add(box(c.w + 0.08, 0.06, c.d + 0.08, MAT.glowG, c.x, CEIL - 0.09, c.z));
    });

    // ---- 前室 & 玻璃自动门 ----
    buildEntrance();
    // ---- 天花 ----
    buildCeiling();
  }

  function buildEntrance() {
    const x1 = 12.30, x2 = 14.60, zS = D + 0.0, zL = S.entry.lobbyZ;
    const lobby = new THREE.Group();
    hall.add(lobby);

    // 前室玻璃盒体（不遮挡内部视线）
    [x1 - 0.6, x2 + 0.6].forEach(function (xx) {
      lobby.add(box(0.06, 2.25, zL - D, MAT.glass, xx, 0.9, (D + zL) / 2));
      lobby.add(box(0.1, 0.9, zL - D, MAT.wall, xx, 0, (D + zL) / 2));
      lobby.add(box(0.12, 0.08, zL - D, MAT.metal, xx, 3.15, (D + zL) / 2));
    });
    lobby.add(box(4.0, 0.18, zL - D, MAT.wallCool, (x1 + x2) / 2, 3.24, (D + zL) / 2));
    // 前室顶灯
    lobby.add(box(2.4, 0.04, 1.2, MAT.glowW, (x1 + x2) / 2, 3.12, D + 1.3));
    // 前室地面
    lobby.add(plate(3.9, zL - D, MAT.stone, (x1 + x2) / 2, 0.01, (D + zL) / 2, -Math.PI / 2));
    // 外门
    lobby.add(box(2.3, 2.5, 0.06, MAT.glass, (x1 + x2) / 2, 0.02, zL - 0.08));
    lobby.add(box(2.42, 2.6, 0.1, MAT.metal, (x1 + x2) / 2, 2.5, zL - 0.08));

    // 门头
    const sign = new THREE.Group();
    const signTex = texCanvas(1024, 256, function (g, w, h) {
      g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ED957'; g.font = '600 74px ' + FONT; g.textAlign = 'center';
      g.fillText('麦麦科技集团 ·  AI 展厅', w / 2, 110);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '400 30px ' + FONT;
      g.fillText('MAIMAI TECHNOLOGY GROUP  ·  AI EXHIBITION HALL', w / 2, 172);
      g.textAlign = 'left';
    });
    const signBoard = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: signTex }));
    signBoard.scale.set(3.4, 0.85, 1);
    signBoard.position.set((x1 + x2) / 2, 2.95, zL - 0.12);
    sign.add(signBoard);
    hall.add(sign);

    // 自动门（两扇，微开）
    const doorGrp = new THREE.Group();
    const dw = (x2 - x1 - 0.2) / 2;
    [-1, 1].forEach(function (s, i) {
      const panel = new THREE.Group();
      const glass = box(dw, 2.55, 0.035, MAT.glass, 0, 0, 0);
      panel.add(glass);
      // 门框
      panel.add(box(dw, 0.06, 0.07, MAT.metal, 0, 2.55, 0));
      panel.add(box(dw, 0.1, 0.07, MAT.metal, 0, 0, 0));
      panel.add(box(0.05, 2.55, 0.07, MAT.metal, -dw / 2 + 0.03, 0, 0));
      panel.add(box(0.05, 2.55, 0.07, MAT.metal, dw / 2 - 0.03, 0, 0));
      // 拉手
      panel.add(box(0.03, 1.0, 0.05, MAT.metal, s * (dw / 2 - 0.14), 0.85, 0.06));
      panel.position.set((x1 + x2) / 2 + s * (dw / 2) + (i === 0 ? 0.18 : -0.18) * -1, 0.04, D - 0.1);
      doorGrp.add(panel);
    });
    hall.add(doorGrp);

    // 感应器
    hall.add(box(0.3, 0.08, 0.16, MAT.dark, (x1 + x2) / 2, 2.62, D - 0.14));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7ED957 }));
    dot.position.set((x1 + x2) / 2, 2.6, D - 0.06);
    hall.add(dot);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.34, 32), new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set((x1 + x2) / 2, 0.02, D - 1.0);
    hall.add(ring);
    dynamic.push({
      obj: ring, fn: function (t) {
        const k = (t % 2.4) / 2.4;
        ring.scale.setScalar(0.7 + k * 1.6);
        ring.material.opacity = 0.55 * (1 - k);
      }
    });

    // 门厅地面标识
    const mark = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({
      map: texCanvas(512, 128, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#38C15A'; g.font = '600 42px ' + FONT; g.textAlign = 'center';
        g.fillText('自动感应门', w / 2, 62);
        g.fillStyle = 'rgba(56,193,90,.6)'; g.font = '400 22px ' + FONT;
        g.fillText('AUTOMATIC DOOR', w / 2, 98);
      }),
      transparent: true
    }));
    mark.scale.set(1.6, 0.4, 1);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set((x1 + x2) / 2, 0.015, D - 1.9);
    hall.add(mark);

    // 前室品牌墙（斜向）
    const lobSignTex = texCanvas(1024, 512, function (g, w, h) {
      g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ED957'; g.font = '700 90px ' + FONT;
      g.fillText('AI', 70, 200);
      g.fillStyle = '#FFFFFF'; g.font = '700 66px ' + FONT;
      g.fillText('赋能产业升级', 70, 300);
      g.fillText('构建美好生活', 70, 386);
      g.fillStyle = 'rgba(255,255,255,.4)'; g.font = '400 24px ' + FONT;
      g.fillText('MAIMAI  ·  SINCE 2015  ·  BEIJING', 72, 452);
    });
    const lobSign = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: lobSignTex }));
    lobSign.scale.set(2.2, 1.1, 1);
    lobSign.position.set((x1 + x2) / 2, 1.75, zL - 0.18);
    hall.add(lobSign);
  }

  function buildCeiling() {
    ceilGroup = new THREE.Group();
    hall.add(ceilGroup);
    // 主吊顶（剖切视图可隐藏）
    const panelMat = std(0xEDEDE7, { roughness: 0.95 });
    ceilPanel = new THREE.Group();
    ceilGroup.add(ceilPanel);
    ceilPanel.add(box(W - 0.6, 0.09, D - 0.6, panelMat, W / 2, CEIL, D / 2));

    // 灯槽（沿南北向）
    const slot = new THREE.MeshBasicMaterial({ color: 0xFFF8E5 });
    [[4.6, 3.9], [12.0, 3.9], [19.6, 3.9], [24.4, 3.6]].forEach(function (p) {
      ceilGroup.add(box(0.12, 0.04, p[1], slot, p[0], CEIL - 0.1, D / 2));
    });
    // 品牌绿洗墙灯槽
    const gslot = new THREE.MeshBasicMaterial({ color: 0x9BE97A });
    ceilGroup.add(box(W - 2.4, 0.04, 0.1, gslot, W / 2, CEIL - 0.1, 1.1));
    ceilGroup.add(box(W - 2.4, 0.04, 0.1, gslot, W / 2, CEIL - 0.1, D - 1.4));

    // 轨道灯
    const railMat = MAT.dark;
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2A2A28, roughness: 0.5, metalness: 0.6 });
    const jobs = [
      [7.0, 1.4, 0], [10.5, 1.4, 0], [14.6, 1.4, 0], [16.6, 1.4, 0],
      [22.0, 1.3, 0], [25.0, 1.3, 0], [26.0, 6.8, 1], [26.0, 9.6, 1],
      [4.0, 12.6, 0], [8.5, 12.6, 0], [21.5, 13.6, 1]
    ];
    jobs.forEach(function (j, idx) {
      const g = new THREE.Group();
      const len = j[2] ? 2.2 : 2.6;
      const rail = box(len, 0.06, 0.06, railMat, 0, 0, 0);
      g.add(rail);
      for (let i = 0; i < 3; i++) {
        const lx = -len / 2 + 0.4 + i * (len - 0.8) / 2;
        const head = cyl(0.055, 0.07, 0.16, 10, lampMat, lx, -0.2, 0);
        g.add(head);
        const spot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), new THREE.MeshBasicMaterial({ color: 0xFFF3D0 }));
        spot.rotation.x = Math.PI / 2;
        spot.position.set(lx, -0.2, 0.001);
        g.add(spot);
      }
      g.position.set(j[0], CEIL - 0.16, j[1]);
      if (j[2]) g.rotation.y = Math.PI / 2;
      ceilGroup.add(g);
    });

    // 演讲区木格栅（随吊顶一起剖切）
    const slatMat = MAT.wood;
    for (let z = 10.0; z < 16.1; z += 0.34) {
      ceilPanel.add(box(8.0, 0.16, 0.06, slatMat, 7.0, CEIL - 0.12, z));
    }
    // 演讲区灯带
    ceilPanel.add(box(7.6, 0.03, 0.08, gslot, 7.0, CEIL - 0.24, 14.9));
    // 主通道两道灯带
    ceilPanel.add(box(W - 4.0, 0.03, 0.09, gslot, W / 2, CEIL - 0.06, 7.1));
    ceilPanel.add(box(W - 4.0, 0.03, 0.09, gslot, W / 2, CEIL - 0.06, 9.4));

    // 洽谈区圆环吊灯
    const ringL = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.03, 8, 48), MAT.glowW);
    ringL.rotation.x = Math.PI / 2;
    ringL.position.set(20.9, CEIL - 0.55, 14.2);
    ceilGroup.add(ringL);
    const ringL2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 40), MAT.glowW);
    ringL2.rotation.x = Math.PI / 2;
    ringL2.position.set(20.9, CEIL - 0.78, 14.2);
    ceilGroup.add(ringL2);

    // 沙盘上方轨道 + 射灯
    ceilGroup.add(box(0.08, 0.07, 3.4, railMat, 24.2, CEIL - 0.12, 8.7));
    ceilGroup.add(box(0.08, 0.07, 3.4, railMat, 28.0, CEIL - 0.12, 8.7));

    // 具身智能区吊装桁架
    const trussMat = MAT.metal;
    [[19.9, 4.5], [27.3, 4.5]].forEach(function (p) {
      ceilGroup.add(box(0.1, 0.1, 4.6, trussMat, p[0], CEIL - 0.5, 2.7));
    });
    ceilGroup.add(box(7.5, 0.1, 0.1, trussMat, 23.6, CEIL - 0.5, 0.5));
    ceilGroup.add(box(7.5, 0.1, 0.1, trussMat, 23.6, CEIL - 0.5, 4.9));
  }

  /* =========================================================
     构建：展项
     ========================================================= */
  function buildExhibits() {
    const zoneLabel = [];

    /* ---------- 01 序厅 ---------- */
    // 品牌主墙（正对入口）
    const brandTex = texCanvas(1600, 1100, drawBrand);
    const brandWall = new THREE.Group();
    brandWall.add(box(3.7, 3.0, 0.22, MAT.deep, 0, 0, 0));
    const brandFace = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: brandTex }));
    brandFace.scale.set(3.56, 2.88, 1);
    brandFace.position.set(0, 1.5, 0.12);
    brandWall.add(brandFace);
    brandWall.add(box(3.8, 0.08, 0.3, MAT.glowG, 0, 3.0, 0));
    brandWall.position.set(13.45, 0, 13.20);
    hall.add(brandWall);

    // 接待台
    const rec = new THREE.Group();
    rec.add(box(2.1, 1.05, 0.72, MAT.white, 0, 0, 0));
    rec.add(box(2.14, 0.06, 0.78, MAT.wood, 0, 1.05, 0));
    rec.add(box(2.0, 0.1, 0.02, MAT.glowG, 0, 0.12, 0.37));
    rec.position.set(16.55, 0, 15.35);
    hall.add(rec);
    // 接待背景墙
    const recBg = makeLightbox(2.4, 1.5, texCanvas(1024, 640, function (g, w, h) {
      g.fillStyle = '#F3F1E8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0B3B2A'; g.font = '700 64px ' + FONT;
      g.fillText('WELCOME', 60, 150);
      g.fillStyle = '#38C15A'; g.font = '600 34px ' + FONT;
      g.fillText('欢迎莅临麦麦科技集团', 60, 220);
      g.fillStyle = 'rgba(11,59,42,.4)'; g.font = '400 22px ' + FONT;
      g.fillText('参观动线全长约 68m  ·  建议时长 25 分钟', 60, 290);
      g.fillStyle = '#38C15A'; g.globalAlpha = .15;
      g.fillRect(60, 330, w - 120, 2);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(11,59,42,.5)'; g.font = '400 20px ' + FONT;
      g.fillText('01 序厅 → 02 演讲 → 03 历程 → 04 布局 → 05 技术', 60, 390);
      g.fillText('06 产品 → 07 具身智能 → 08 沙盘 → 09 罗斯蒙德 → 10 洽谈', 60, 430);
    }));
    recBg.position.set(17.55, 0.25, 15.9);
    recBg.rotation.y = -Math.PI / 2;
    hall.add(recBg);

    // 导览立屏
    addKiosk(16.9, 13.9, -Math.PI * 0.1, '导览', drawServe);

    /* ---------- 02 演讲区 ---------- */
    // 舞台
    hall.add(box(7.6, 0.22, 1.3, MAT.wood, 6.9, 0, 15.55));
    hall.add(box(7.62, 0.05, 0.06, MAT.glowG, 6.9, 0.18, 14.9));
    // 主屏
    const mainScreenTex = texCanvas(2048, 880, function (g, w, h) {
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#083A28'); grd.addColorStop(0.5, '#0E5B3C'); grd.addColorStop(1, '#0A3223');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(126,217,87,.12)'; g.lineWidth = 2;
      for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(w * 0.83, h * 0.5, 120 + i * 80, 0, 6.283); g.stroke(); }
      g.fillStyle = '#7ED957'; g.font = '500 30px ' + FONT;
      g.fillText('MAIMAI TECHNOLOGY GROUP  ·  AI + AGRICULTURE', 110, 120);
      g.fillStyle = '#FFFFFF'; g.font = '700 128px ' + FONT;
      g.fillText('用 AI 重写', 108, 300);
      g.fillStyle = '#9BEF6F'; g.font = '700 128px ' + FONT;
      g.fillText('农业的底层代码', 108, 430);
      g.fillStyle = 'rgba(233,242,236,.62)'; g.font = '400 34px ' + FONT;
      g.fillText('国内唯一「农业 + 人工智能」国家级专精特新「小巨人」企业', 110, 520);
      const nums = [['170+', '中国 500 强客户'], ['190+', '数字农场'], ['100 亿', '总产能'], ['2000+', '场景模型']];
      nums.forEach(function (n, i) {
        const x = 110 + i * 330;
        g.fillStyle = '#9BEF6F'; g.font = '700 64px ' + FONT;
        g.fillText(n[0], x, h - 150);
        g.fillStyle = 'rgba(233,242,236,.5)'; g.font = '400 24px ' + FONT;
        g.fillText(n[1], x, h - 108);
      });
      g.fillStyle = 'rgba(126,217,87,.6)';
      g.fillRect(110, h - 250, 180, 4);
    });
    const mainScreen = makeScreen(7.2, 3.0, mainScreenTex);
    mainScreen.position.set(6.9, 0.52, 16.10);
    mainScreen.rotation.y = Math.PI;
    hall.add(mainScreen);
    // 主屏背面（朝序厅方向的品牌背板）
    const backTex = texCanvas(1600, 700, function (g, w, h) {
      g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(126,217,87,.12)'; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * 0.5, h * 0.52, 60 + i * 62, 0, 6.283); g.stroke(); }
      g.fillStyle = '#7ED957'; g.font = '400 26px ' + FONT; g.textAlign = 'center';
      g.fillText('MAIMAI TECHNOLOGY GROUP', w / 2, h * 0.34);
      g.fillStyle = '#FFFFFF'; g.font = '700 86px ' + FONT;
      g.fillText('麦麦科技集团', w / 2, h * 0.55);
      g.fillStyle = '#9BEF6F'; g.font = '500 34px ' + FONT;
      g.fillText('AI + 农业  ·  中国方案', w / 2, h * 0.70);
      g.textAlign = 'left';
    });
    const mainBack = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: backTex }));
    mainBack.material.toneMapped = false;
    mainBack.scale.set(7.26, 3.05, 1);
    mainBack.position.set(6.9, 2.04, 16.06);
    hall.add(mainBack);
    // 侧屏
    const sideT = texCanvas(720, 1280, function (g, w, h) {
      g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ED957'; g.font = '400 24px ' + FONT;
      g.fillText('AGENDA', 56, 90);
      g.fillStyle = '#FFFFFF'; g.font = '600 48px ' + FONT;
      g.fillText('参观流程', 54, 160);
      const steps = ['集团汇报 8min', '发展历程 3min', '技术与产品 6min', '具身智能 4min', '案例沙盘 4min'];
      steps.forEach(function (s, i) {
        g.fillStyle = 'rgba(255,255,255,.06)';
        roundRect(g, 48, 220 + i * 120, w - 96, 92, 8); g.fill();
        g.fillStyle = '#7ED957'; g.font = '700 30px ' + FONT;
        g.fillText('0' + (i + 1), 70, 258 + i * 120);
        g.fillStyle = '#EAF3EC'; g.font = '400 24px ' + FONT;
        g.fillText(s, 128, 268 + i * 120);
      });
    });
    [-1, 1].forEach(function (s) {
      const sp = makeScreen(0.9, 1.6, sideT, { depth: 0.06 });
      sp.position.set(6.9 + s * 3.95, 1.2, 16.12);
      sp.rotation.y = Math.PI;
      hall.add(sp);
    });

    // 讲台
    const lectern = new THREE.Group();
    lectern.add(box(0.7, 1.05, 0.5, MAT.white, 0, 0, 0));
    lectern.add(box(0.74, 0.06, 0.54, MAT.wood, 0, 1.05, 0));
    lectern.add(box(0.6, 0.02, 0.36, MAT.glowG, 0, 1.09, 0.02));
    lectern.position.set(9.35, 0.22, 15.0);
    hall.add(lectern);

    // 座椅（3 排 × 8）
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 8; c++) {
        const x = 4.05 + c * 0.72;
        const z = 11.35 + r * 0.95;
        const ch = chair(x, z, 0, r === 2 ? MAT.fabricCream : MAT.fabricGreen);
        furnGroup.add(ch);
      }
    }
    // 演讲区木饰面隔断（北段留出参观入口）
    hall.add(box(0.1, 2.45, 2.9, MAT.wood, 10.62, 0, 14.45));
    hall.add(box(0.12, 0.06, 2.94, MAT.dark, 10.62, 2.45, 14.45));
    hall.add(box(0.12, 0.05, 2.94, MAT.dark, 10.62, 0, 14.45));

    /* ---------- 03 发展历程 ---------- */
    const timeTex = texCanvas(2048, 960, drawTimeline);
    const tl = makeLightbox(4.6, 2.2, timeTex);
    tl.position.set(0.30, 0.55, 7.15);
    tl.rotation.y = Math.PI / 2;
    hall.add(tl);
    // 展柜
    const vitrine = new THREE.Group();
    vitrine.add(box(1.7, 0.9, 0.62, MAT.white, 0, 0, 0));
    vitrine.add(box(1.6, 0.62, 0.55, MAT.glass, 0, 0.9, 0));
    vitrine.add(box(1.7, 0.04, 0.66, MAT.wood, 0, 0.88, 0));
    // 展品
    for (let i = 0; i < 3; i++) {
      const m = cyl(0.1, 0.12, 0.22, 12, MAT.metal, -0.5 + i * 0.5, 0.95, 0);
      vitrine.add(m);
    }
    vitrine.position.set(1.45, 0, 8.9);
    hall.add(vitrine);
    // 顶部射灯
    hall.add(box(0.1, 0.08, 1.6, MAT.dark, 0.55, CEIL - 0.14, 7.2));

    /* ---------- 04 集团布局 ---------- */
    const netTex = texCanvas(2048, 1150, drawNetwork);
    const netBox = makeLightbox(5.3, 2.75, netTex);
    netBox.position.set(3.3, 0.45, 0.36);
    hall.add(netBox);
    // 前景：区域总部光柱
    const hq = [['北京', 0.75], ['南京', 1.75], ['武汉', 2.75], ['重庆', 3.75]];
    hq.forEach(function (h, i) {
      const x = 1.05 + i * 1.42;
      const post = new THREE.Group();
      post.add(cyl(0.16, 0.2, 0.94, 16, MAT.dark, 0, 0, 0));
      post.add(cyl(0.14, 0.14, 0.02, 16, MAT.glowG, 0, 0.94, 0));
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.11, 1.5, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = 1.7;
      post.add(beam);
      const tag = makeTextSprite(h[0], '#EAFBEF', 'rgba(11,59,42,.85)');
      tag.scale.set(0.5, 0.16, 1);
      tag.position.set(0, 1.06, 0);
      post.add(tag);
      post.position.set(x, 0, 2.35);
      furnGroup.add(post);
    });
    addKiosk(5.55, 2.0, -Math.PI * 0.35, '布局', drawNetwork);

    /* ---------- 05 核心技术 ---------- */
    const coreTex = texCanvas(2048, 1060, drawCore);
    const coreScreen = makeScreen(5.6, 2.75, coreTex);
    coreScreen.position.set(9.5, 0.45, 0.36);
    hall.add(coreScreen);
    // 模型塔
    const tower = new THREE.Group();
    tower.add(cyl(0.62, 0.72, 0.1, 28, MAT.dark, 0, 0, 0));
    for (let i = 0; i < 3; i++) {
      const r = 0.52 - i * 0.09;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 28),
        new THREE.MeshPhysicalMaterial({ color: 0x9FE8B4, transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.1 }));
      disc.position.y = 0.45 + i * 0.42;
      tower.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.012, 8, 40), MAT.glowG);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.45 + i * 0.42;
      tower.add(ring);
    }
    const coreBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, 1.9, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
    coreBeam.position.y = 1.5;
    tower.add(coreBeam);
    tower.position.set(7.35, 0, 2.55);
    furnGroup.add(tower);
    dynamic.push({ obj: tower, fn: function (t) { tower.rotation.y = t * 0.25; } });

    // 交互台
    addTouchTable(11.1, 2.85, 2.5, 0.9);
    // 柱面数据
    // （柱装饰已统一处理）

    /* ---------- 06 产品矩阵 ---------- */
    const moTex = texCanvas(1100, 1400, function (g, w, h) { drawProduct(g, w, h, 'mo'); });
    const mouTex = texCanvas(1100, 1400, function (g, w, h) { drawProduct(g, w, h, 'mou'); });
    const moScreen = makeScreen(2.3, 2.9, moTex, { depth: 0.08 });
    moScreen.position.set(14.05, 0.4, 0.36);
    hall.add(moScreen);
    const mouScreen = makeScreen(2.3, 2.9, mouTex, { depth: 0.08 });
    mouScreen.position.set(16.65, 0.4, 0.36);
    hall.add(mouScreen);

    // 产品展台
    const prodTable = new THREE.Group();
    prodTable.add(box(2.7, 0.9, 1.0, MAT.white, 0, 0, 0));
    prodTable.add(box(2.74, 0.05, 1.04, MAT.wood, 0, 0.9, 0));
    prodTable.add(box(2.6, 0.03, 0.02, MAT.glowG, 0, 0.06, 0.51));
    // 服务器模型
    const rack = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      rack.add(box(0.55, 0.32, 0.5, i === 1 ? MAT.deep : MAT.dark, -0.9 + i * 0.06, 0.1 + i * 0.36, 0));
      rack.add(box(0.5, 0.02, 0.02, MAT.glowG, -0.9, 0.25 + i * 0.36, 0.26));
    }
    rack.position.set(-0.7, 0.95, 0);
    prodTable.add(rack);
    // 一体机
    const aio = new THREE.Group();
    aio.add(box(0.62, 0.72, 0.12, MAT.dark, 0, 0.2, 0));
    aio.add(box(0.56, 0.01, 0.13, MAT.emerald, 0, 0.9, 0.005));
    aio.position.set(0.95, 0.95, 0);
    prodTable.add(aio);
    prodTable.position.set(15.35, 0, 2.15);
    furnGroup.add(prodTable);

    /* ---------- 07 具身智能 ---------- */
    buildEmbodied();

    /* ---------- 08 沙盘 ---------- */
    buildSandbox();

    /* ---------- 09 罗斯蒙德 ---------- */
    buildRosmond();

    /* ---------- 10 洽谈 ---------- */
    const ecoTex = texCanvas(2048, 1150, drawEco);
    const ecoWall = makeLightbox(4.9, 2.6, ecoTex);
    ecoWall.position.set(20.85, 0.4, D - 0.36);
    ecoWall.rotation.y = Math.PI;
    hall.add(ecoWall);

    furnGroup.add(sofa(19.35, 13.6, 2.1, Math.PI / 2, MAT.fabricGreen));
    furnGroup.add(sofa(22.55, 13.6, 2.1, -Math.PI / 2, MAT.fabricCream));
    furnGroup.add(table(20.95, 13.6, 1.2, 0.7, 0.4, MAT.wood));
    furnGroup.add(chair(20.95, 12.5, 0, MAT.fabricGrey));
    furnGroup.add(chair(20.95, 14.7, Math.PI, MAT.fabricGrey));
    furnGroup.add(plant(18.4, 15.6, 1.0));
    furnGroup.add(plant(23.5, 15.7, 0.9));
    furnGroup.add(plant(17.95, 11.85, 0.8));

    // 茶水吧台
    const bar = new THREE.Group();
    bar.add(box(1.9, 1.0, 0.6, MAT.wood, 0, 0, 0));
    bar.add(box(1.94, 0.05, 0.64, MAT.white, 0, 1.0, 0));
    bar.add(box(1.8, 0.04, 0.02, MAT.glowG, 0, 0.08, 0.31));
    bar.position.set(21.3, 0, 16.0);
    hall.add(bar);

    // 生态合作墙前装饰
    furnGroup.add(plant(18.2, 12.0, 0.85));
    furnGroup.add(plant(23.6, 12.1, 0.85));

    // 通道上方吊挂导视
    hangSign(7.2, 7.7, '02  演讲区', 'AUDITORIUM  →');
    hangSign(15.4, 7.7, '05 / 06  技术与产品', 'CORE AI  ·  PRODUCTS');
    hangSign(23.4, 8.2, '08  数字沙盘', 'SANDBOX  →');
  }

  function hangSign(x, z, title, sub) {
    const g = new THREE.Group();
    const tex = texCanvas(900, 260, function (ctx, w, h) {
      ctx.fillStyle = '#0B3B2A'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#7ED957'; ctx.fillRect(0, 0, 10, h);
      ctx.fillStyle = '#FFFFFF'; ctx.font = '600 62px ' + FONT;
      ctx.fillText(title, 46, 110);
      ctx.fillStyle = 'rgba(155,239,111,.7)'; ctx.font = '400 30px ' + FONT;
      ctx.fillText(sub, 46, 176);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.fillRect(46, 204, w - 120, 2);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    mat.toneMapped = false;
    const board = new THREE.Mesh(planeGeo, mat);
    board.scale.set(1.75, 0.5, 1);
    board.position.y = 2.42;
    g.add(board);
    // 边框
    g.add(box(1.8, 0.54, 0.02, MAT.dark, 0, 2.15, -0.015));
    // 吊杆
    [-0.75, 0.75].forEach(function (dx) {
      g.add(box(0.015, 0.55, 0.015, MAT.metal, dx, 2.67, 0));
    });
    g.position.set(x, 0, z);
    g.rotation.y = Math.PI / 2;
    hall.add(g);
  }

  function makeTextSprite(text, color, bg) {
    const t = texCanvas(512, 160, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      if (bg) {
        g.fillStyle = bg;
        roundRect(g, 4, 4, w - 8, h - 8, 10); g.fill();
      }
      g.fillStyle = color || '#fff';
      g.font = '600 60px ' + FONT; g.textAlign = 'center';
      g.fillText(text, w / 2, h / 2 + 22);
      g.textAlign = 'left';
    });
    const m = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    m.scale.set(0.8, 0.25, 1);
    return m;
  }

  function addKiosk(x, z, ry, title, drawFn) {
    const g = new THREE.Group();
    g.add(box(0.62, 0.06, 0.42, MAT.dark, 0, 0, 0));
    g.add(box(0.1, 1.35, 0.1, MAT.metal, 0, 0.06, 0));
    const tex = texCanvas(700, 1000, drawFn);
    const scr = makeScreen(0.62, 0.92, tex, { depth: 0.05, glow: false });
    scr.position.set(0, 1.35, 0);
    scr.rotation.x = -0.12;
    g.add(scr);
    g.add(box(0.7, 0.08, 0.5, MAT.dark, 0, 2.2, 0));
    g.position.set(x, 0, z);
    g.rotation.y = ry || 0;
    furnGroup.add(g);
  }

  function addTouchTable(x, z, w, d) {
    const g = new THREE.Group();
    g.add(box(w, 0.72, d, MAT.white, 0, 0, 0));
    g.add(box(w + 0.04, 0.05, d + 0.04, MAT.dark, 0, 0.72, 0));
    const t = texCanvas(1000, 600, drawCore);
    const top = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: t }));
    top.scale.set(w - 0.12, d - 0.12, 1);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.79;
    g.add(top);
    g.position.set(x, 0, z);
    furnGroup.add(g);
  }

  /* ---------- 具身智能 ---------- */
  function buildEmbodied() {
    const grp = new THREE.Group();
    hall.add(grp);

    // 训练场地面（浅色矩形 + 网格）
    const arena = plate(7.6, 3.2, std(0x4E5652, { roughness: 0.95 }), 23.6, 0.012, 2.55, -Math.PI / 2);
    grp.add(arena);
    const grid = new THREE.GridHelper(7.6, 16, 0x7ED957, 0x5C6A63);
    grid.position.set(23.6, 0.018, 2.55);
    grid.material.opacity = 0.25; grid.material.transparent = true;
    grp.add(grid);

    // 围栏
    const postMat = MAT.metal;
    const railMat = std(0x2F3B35, { roughness: 0.4, metalness: 0.6 });
    const fx1 = 19.85, fx2 = 27.4, fz1 = 0.95, fz2 = 4.15;
    // 玻璃围挡
    grp.add(box(fx2 - fx1, 1.05, 0.02, MAT.glassClear, (fx1 + fx2) / 2, 0.14, fz2));
    grp.add(box(0.02, 1.05, fz2 - fz1, MAT.glassClear, fx1, 0.14, (fz1 + fz2) / 2));
    grp.add(box(0.02, 1.05, fz2 - fz1, MAT.glassClear, fx2, 0.14, (fz1 + fz2) / 2));
    // 立柱
    for (let x = fx1; x <= fx2 + 0.01; x += 1.26) {
      grp.add(box(0.06, 1.22, 0.06, postMat, x, 0, fz2));
      if (x <= fx1 + 1.3 || x >= fx2 - 1.3) grp.add(box(0.06, 1.22, 0.06, postMat, x, 0, fz1));
    }
    grp.add(box(fx2 - fx1, 0.05, 0.05, railMat, (fx1 + fx2) / 2, 1.22, fz2));
    // 围栏灯带
    grp.add(box(fx2 - fx1, 0.025, 0.03, MAT.glowG, (fx1 + fx2) / 2, 1.28, fz2));

    // 人形机器人
    const robot = humanoid();
    robot.position.set(23.3, 0, 2.45);
    robot.rotation.y = -0.5;
    grp.add(robot);
    dynamic.push({
      obj: robot, fn: function (t) {
        robot.position.y = Math.sin(t * 1.6) * 0.012;
        robot.getObjectByName('head').rotation.y = Math.sin(t * 0.5) * 0.5;
      }
    });
    // 机器人底座光
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 40),
      new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(23.3, 0.03, 2.45);
    grp.add(halo);

    // 机械臂 ×2
    const arm1 = robotArm(1);
    arm1.position.set(21.1, 0, 1.75);
    arm1.rotation.y = 0.4;
    grp.add(arm1);
    const arm2 = robotArm(-1);
    arm2.position.set(26.3, 0, 3.2);
    arm2.rotation.y = -2.2;
    grp.add(arm2);
    dynamic.push({
      obj: arm1, fn: function (t) { arm1.userData.j1.rotation.y = 0.5 + Math.sin(t * 0.7) * 0.4; arm1.userData.j2.rotation.z = -0.5 + Math.sin(t * 0.9 + 1) * 0.25; }
    });
    dynamic.push({
      obj: arm2, fn: function (t) { arm2.userData.j1.rotation.y = -0.6 + Math.sin(t * 0.6 + 2) * 0.5; arm2.userData.j2.rotation.z = -0.4 + Math.sin(t * 0.8 + 0.5) * 0.3; }
    });

    // AGV
    const agv = new THREE.Group();
    agv.add(box(0.85, 0.22, 0.6, MAT.white, 0, 0.06, 0));
    agv.add(box(0.78, 0.04, 0.52, MAT.glowG, 0, 0.28, 0));
    for (let i = 0; i < 4; i++) {
      const w = cyl(0.09, 0.09, 0.06, 12, MAT.dark, (i % 2 ? 0.3 : -0.3), 0.02, (i > 1 ? 0.25 : -0.25));
      w.rotation.x = Math.PI / 2;
      agv.add(w);
    }
    agv.position.set(25.2, 0, 1.5);
    grp.add(agv);
    dynamic.push({
      obj: agv, fn: function (t) {
        const p = (t * 0.12) % 1;
        agv.position.x = 20.5 + p * 6.2;
        agv.rotation.y = Math.PI / 2;
      }
    });

    // 动捕架
    const mocap = new THREE.Group();
    const mMat = MAT.metal;
    [[-1.2, -1.0], [1.2, -1.0], [-1.2, 1.0], [1.2, 1.0]].forEach(function (p) {
      mocap.add(cyl(0.035, 0.035, 2.3, 8, mMat, p[0], 0, p[1]));
      const cam = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), MAT.dark);
      cam.position.set(p[0], 2.3, p[1]);
      mocap.add(cam);
    });
    mocap.add(box(2.5, 0.05, 0.05, mMat, 0, 2.3, -1.0));
    mocap.add(box(2.5, 0.05, 0.05, mMat, 0, 2.3, 1.0));
    mocap.position.set(20.9, 0, 3.3);
    grp.add(mocap);

    // 采集工作台
    const desk = new THREE.Group();
    desk.add(box(1.5, 0.75, 0.7, MAT.white, 0, 0, 0));
    desk.add(box(0.6, 0.4, 0.04, MAT.dark, -0.3, 0.95, -0.1));
    desk.add(box(0.58, 0.36, 0.005, new THREE.MeshBasicMaterial({ color: 0x2E5B46 }), -0.3, 0.95, -0.12));
    desk.add(box(0.5, 0.05, 0.3, MAT.dark, 0.45, 0.78, 0));
    desk.position.set(26.05, 0, 4.62);
    grp.add(desk);

    // 后墙 3 屏
    const embTex = texCanvas(1600, 900, drawEmbodied);
    const embScreen = makeScreen(3.6, 2.0, embTex, { depth: 0.08 });
    embScreen.position.set(22.4, 0.45, 0.36);
    hall.add(embScreen);
    const t2 = texCanvas(600, 1000, function (g, w, h) {
      g.fillStyle = '#0C2C22'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ED957'; g.font = '400 20px ' + FONT;
      g.fillText('DATA', 40, 60);
      g.fillStyle = '#fff'; g.font = '600 40px ' + FONT;
      g.fillText('训练数据', 38, 112);
      const rows = [['视觉样本', '1.2 M'], ['动作序列', '86 K'], ['标注帧', '540 K'], ['场景数', '32']];
      rows.forEach(function (r, i) {
        const y = 190 + i * 120;
        g.fillStyle = 'rgba(255,255,255,.05)';
        roundRect(g, 36, y, w - 72, 88, 6); g.fill();
        g.fillStyle = 'rgba(233,242,236,.55)'; g.font = '400 20px ' + FONT;
        g.fillText(r[0], 54, y + 34);
        g.fillStyle = '#9BEF6F'; g.font = '700 30px ' + FONT;
        g.fillText(r[1], 54, y + 68);
      });
    });
    [19.9, 25.2].forEach(function (x) {
      const s = makeScreen(1.0, 1.7, t2, { depth: 0.06 });
      s.position.set(x, 1.15, 0.36);
      hall.add(s);
    });
  }

  function humanoid() {
    const g = new THREE.Group();
    const bodyMat = std(0xF0F2EC, { roughness: 0.42, metalness: 0.15 });
    const darkMat = std(0x252B28, { roughness: 0.4, metalness: 0.5 });
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x7ED957 });

    // 腿
    [-0.16, 0.16].forEach(function (x) {
      const thigh = box(0.16, 0.52, 0.18, bodyMat, x, 0.72, 0);
      g.add(thigh);
      g.add(box(0.14, 0.5, 0.16, bodyMat, x, 0.2, 0));
      g.add(box(0.17, 0.08, 0.28, darkMat, x, 0.02, 0.04));
      g.add(cyl(0.09, 0.09, 0.12, 10, darkMat, x, 0.62, 0));
    });
    // 髋
    g.add(box(0.44, 0.22, 0.26, darkMat, 0, 1.18, 0));
    // 躯干
    g.add(box(0.5, 0.62, 0.3, bodyMat, 0, 1.38, 0));
    g.add(box(0.28, 0.16, 0.02, greenMat, 0, 1.62, 0.16));
    g.add(box(0.52, 0.06, 0.32, darkMat, 0, 1.34, 0));
    // 肩
    g.add(box(0.66, 0.12, 0.24, darkMat, 0, 1.96, 0));
    // 手臂
    [-0.4, 0.4].forEach(function (x) {
      g.add(cyl(0.075, 0.075, 0.34, 10, bodyMat, x, 1.62, 0));
      g.add(box(0.13, 0.34, 0.14, bodyMat, x, 1.28, 0));
      g.add(cyl(0.07, 0.07, 0.12, 10, darkMat, x, 1.58, 0));
      g.add(box(0.12, 0.16, 0.1, darkMat, x, 1.14, 0.02));
    });
    // 颈 + 头
    g.add(cyl(0.06, 0.06, 0.1, 10, darkMat, 0, 2.0, 0));
    const head = new THREE.Group();
    head.name = 'head';
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), bodyMat);
    skull.scale.set(0.95, 1.08, 1);
    skull.position.y = 2.2;
    head.add(skull);
    // 面罩
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.172, 18, 12, 0, Math.PI * 2, 0.9, 0.9), darkMat);
    visor.position.y = 2.2;
    visor.rotation.x = 0.2;
    head.add(visor);
    head.add(box(0.06, 0.02, 0.02, greenMat, 0, 2.22, 0.17));
    head.position.y = 0;
    g.add(head);
    g.scale.setScalar(0.92);
    return g;
  }

  function robotArm(dir) {
    const g = new THREE.Group();
    const baseMat = std(0xEDEFE9, { roughness: 0.35, metalness: 0.25 });
    const jointMat = std(0x2B332E, { roughness: 0.35, metalness: 0.6 });
    g.add(cyl(0.24, 0.3, 0.1, 20, jointMat, 0, 0, 0));
    const j1 = new THREE.Group();
    j1.position.y = 0.1;
    j1.add(cyl(0.18, 0.18, 0.24, 18, baseMat, 0, 0, 0));
    const j2 = new THREE.Group();
    j2.position.y = 0.24;
    j2.rotation.z = -0.5 * dir;
    // 大臂
    j2.add(box(0.11, 0.66, 0.13, baseMat, 0, 0.33, 0));
    j2.add(cyl(0.075, 0.075, 0.14, 12, jointMat, 0, 0.68, 0));
    const j3 = new THREE.Group();
    j3.position.y = 0.68;
    j3.rotation.z = 0.85 * dir;
    j3.add(box(0.09, 0.52, 0.11, baseMat, 0, 0.26, 0));
    // 腕 + 夹爪
    const j4 = new THREE.Group();
    j4.position.y = 0.52;
    j4.add(cyl(0.06, 0.06, 0.1, 12, jointMat, 0, 0, 0));
    j4.add(box(0.04, 0.16, 0.03, jointMat, -0.05, 0.1, 0));
    j4.add(box(0.04, 0.16, 0.03, jointMat, 0.05, 0.1, 0));
    j4.add(box(0.10, 0.06, 0.04, jointMat, 0, 0.18, 0));
    j3.add(j4);
    j2.add(j3);
    j1.add(j2);
    g.add(j1);
    g.userData.j1 = j1;
    g.userData.j2 = j2;
    return g;
  }

  /* ---------- 数字沙盘 ---------- */
  function buildSandbox() {
    const grp = new THREE.Group();
    hall.add(grp);

    const bx = 26.15, bz = 8.7;
    const bw = 3.5, bd = 3.0;

    // 底座
    grp.add(box(bw, 0.82, bd, MAT.dark, bx, 0, bz));
    grp.add(box(bw + 0.1, 0.06, bd + 0.1, std(0x111815, { roughness: 0.3, metalness: 0.6 }), bx, 0.82, bz));
    grp.add(box(bw - 0.1, 0.02, 0.03, MAT.glowG, bx, 0.12, bz + bd / 2 - 0.01));
    // 台面
    const surf = plate(bw - 0.24, bd - 0.24, std(0xE8E3D2, { roughness: 0.9 }), bx, 0.885, bz, -Math.PI / 2);
    grp.add(surf);

    // ---- 区域 1：智慧农业小镇（左前）----
    const a1 = new THREE.Group();
    a1.position.set(bx - 0.92, 0.89, bz + 0.55);
    // 农田
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const w = 0.26, d = 0.13;
        const m = std([0x4E8F4A, 0x6FA84E, 0x8FBA55][(i + j) % 3], { roughness: 0.95 });
        const f = box(w, 0.035 + Math.random() * 0.02, d, m, -0.28 + i * 0.3, 0, -0.18 + j * 0.2);
        a1.add(f);
      }
    }
    // 玻璃温室
    const green = new THREE.Group();
    green.add(box(0.46, 0.16, 0.28, MAT.glassClear, 0, 0, 0));
    green.add(box(0.48, 0.02, 0.3, std(0x8FB6A5, { roughness: 0.5 }), 0, 0.16, 0));
    green.position.set(0.35, 0.03, -0.2);
    a1.add(green);
    // 建筑
    a1.add(box(0.2, 0.3, 0.16, MAT.white, -0.05, 0.02, 0.28));
    a1.add(box(0.22, 0.02, 0.18, MAT.green ? MAT.glowG : MAT.glowG, -0.05, 0.32, 0.28));
    // 树
    for (let i = 0; i < 6; i++) {
      a1.add(tree(0.2 + Math.random() * 0.5, -0.3 + Math.random() * 0.6, 0.05));
    }
    grp.add(a1);

    // ---- 区域 2：葡萄园（右前）----
    const a2 = new THREE.Group();
    a2.position.set(bx + 0.62, 0.89, bz + 0.58);
    for (let i = 0; i < 5; i++) {
      const row = box(0.06, 0.05, 0.42, std(0x3F7B3F, { roughness: 0.9 }), -0.3 + i * 0.16, 0, 0.05);
      a2.add(row);
      // 支架
      for (let k = 0; k < 3; k++) {
        a2.add(box(0.015, 0.12, 0.015, MAT.metal, -0.3 + i * 0.16, 0, -0.15 + k * 0.2));
      }
    }
    // 传感器
    a2.add(cyl(0.02, 0.02, 0.22, 8, MAT.metal, 0.34, 0, 0.1));
    a2.add(box(0.09, 0.05, 0.01, std(0x2B4A8F), 0.34, 0.22, 0.1));
    grp.add(a2);

    // ---- 区域 3：港口（后区）----
    const a3 = new THREE.Group();
    a3.position.set(bx - 0.3, 0.89, bz - 0.62);
    // 水面
    a3.add(box(1.9, 0.02, 0.72, std(0x2D6C82, { roughness: 0.25, metalness: 0.5, transparent: true, opacity: 0.9 }), 0, 0, 0));
    // 码头
    a3.add(box(1.9, 0.05, 0.22, std(0xA9A79C, { roughness: 0.9 }), 0, 0.02, -0.28));
    // 岸桥
    [-0.55, 0.05, 0.6].forEach(function (x) {
      const crane = new THREE.Group();
      crane.add(box(0.04, 0.36, 0.04, MAT.metal, -0.1, 0, 0));
      crane.add(box(0.04, 0.36, 0.04, MAT.metal, 0.1, 0, 0));
      crane.add(box(0.42, 0.03, 0.04, MAT.metal, 0, 0.36, 0));
      crane.add(box(0.14, 0.1, 0.14, std(0xE0642F, { roughness: 0.7 }), 0.24, 0.26, 0));
      crane.position.set(x, 0.03, 0.18);
      a3.add(crane);
    });
    // 集装箱
    for (let i = 0; i < 8; i++) {
      const c = [0xE0642F, 0x2F6FA8, 0x4C8C4A, 0xD9A63C][i % 4];
      a3.add(box(0.16, 0.09, 0.1, std(c, { roughness: 0.8 }), -0.75 + (i % 4) * 0.2, 0.03, -0.32 + Math.floor(i / 4) * 0.1));
    }
    grp.add(a3);

    // ---- 玻璃罩（边线）----
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x9BE97A, transparent: true, opacity: 0.5 });
    const boxEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(bw - 0.16, 0.42, bd - 0.16)), edgeMat);
    boxEdges.position.set(bx, 1.1, bz);
    grp.add(boxEdges);

    // 扫描光
    const scan = plate(bw - 0.3, 0.32, new THREE.MeshBasicMaterial({
      color: 0x7ED957, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false
    }), bx, 1.06, bz, -Math.PI / 2);
    grp.add(scan);
    dynamic.push({
      obj: scan, fn: function (t) {
        scan.position.z = bz - 1.2 + ((t * 0.35) % 1) * 2.4;
        scan.material.opacity = 0.22 * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.8)));
      }
    });

    // 悬浮数据牌
    const tags = [['01 智慧农业小镇', 0x7ED957], ['02 葡萄 AI 大模型', 0x9BE97A], ['03 港口安全生产', 0xE0B45C]];
    tags.forEach(function (tg, i) {
      const sp = makeTextSprite(tg[0], '#EAFBEF', 'rgba(9,32,23,.88)');
      sp.scale.set(1.05, 0.26, 1);
      sp.position.set(bx - 1.1 + i * 1.1, 1.72 + (i % 2) * 0.1, bz - 0.1);
      grp.add(sp);
    });

    // 沙盘上方环屏（简化：三块弧形屏用平面模拟）
    const rimTex = texCanvas(1600, 380, function (g, w, h) {
      g.fillStyle = '#07211A'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ED957'; g.font = '600 42px ' + FONT;
      g.fillText('DIGITAL TWIN  ·  数字孪生沙盘  ·  数据实时联动', 44, 80);
      g.fillStyle = 'rgba(233,242,236,.5)'; g.font = '400 26px ' + FONT;
      g.fillText('气象 / 土壤 / 长势 / 产量 / 安全  ·  5 类数据源   ·   3 大业务场景', 44, 132);
      for (let i = 0; i < 5; i++) {
        const x = 44 + i * 300;
        g.fillStyle = 'rgba(126,217,87,.12)';
        roundRect(g, x, 190, 270, 120, 8); g.fill();
        g.fillStyle = '#9BEF6F'; g.font = '700 34px ' + FONT;
        g.fillText(['1.2 万亩', '32 个', '98.6%', '286 台', '0 事故'][i], x + 20, 246);
        g.fillStyle = 'rgba(233,242,236,.45)'; g.font = '400 18px ' + FONT;
        g.fillText(['服务面积', '接入农场', '识别准确率', '在线设备', '安全事件'][i], x + 20, 280);
      }
    });
    const rim = makeScreen(3.2, 0.8, rimTex, { depth: 0.05, glow: false });
    rim.position.set(bx, 2.05, bz + 1.35);
    rim.rotation.y = Math.PI;
    grp.add(rim);
    const rim2 = rim.clone();
    rim2.position.set(bx - 1.6, 2.05, bz);
    rim2.rotation.y = Math.PI / 2;
    grp.add(rim2);

    // 触摸屏立牌
    addKiosk(23.15, 10.1, -0.5, '沙盘', drawSandbox);
    addKiosk(23.2, 6.4, 0.5, '沙盘', drawSandbox);
  }

  function tree(x, z, y) {
    const g = new THREE.Group();
    g.add(cyl(0.012, 0.016, 0.09, 6, std(0x6B4F2E), 0, 0, 0));
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 8), std(0x2F6E3C, { roughness: 0.9 }));
    crown.position.y = 0.13;
    g.add(crown);
    g.position.set(x, y || 0, z);
    return g;
  }

  /* ---------- 罗斯蒙德专区 ---------- */
  function buildRosmond() {
    const grp = new THREE.Group();
    hall.add(grp);

    // 东墙关系树灯箱
    const rTex = texCanvas(2048, 1000, drawRosmond);
    const rWall = makeLightbox(3.9, 1.95, rTex);
    rWall.position.set(W - 0.30, 0.55, 13.6);
    rWall.rotation.y = -Math.PI / 2;
    grp.add(rWall);
    // 灯箱边框
    grp.add(box(0.08, 2.06, 4.02, MAT.dark, W - 0.44, 0.5, 13.6));

    // 中央产品展台
    const podium = new THREE.Group();
    podium.add(box(1.5, 0.85, 1.2, MAT.white, 0, 0, 0));
    podium.add(box(1.54, 0.05, 1.24, MAT.wood, 0, 0.85, 0));
    podium.add(box(1.4, 0.02, 0.02, MAT.glowG, 0, 0.08, 0.61));
    // 产品机箱
    podium.add(box(0.5, 0.18, 0.42, MAT.dark, -0.32, 0.9, 0.1));
    podium.add(box(0.46, 0.01, 0.02, MAT.glowG, -0.32, 1.0, 0.32));
    podium.add(box(0.5, 0.18, 0.42, MAT.dark, 0.28, 0.9, -0.12));
    podium.add(box(0.46, 0.01, 0.02, MAT.glowG, 0.28, 1.0, 0.1));
    // 亚克力罩
    podium.add(box(1.32, 0.55, 1.0, MAT.glassClear, 0, 0.9, 0));
    podium.position.set(25.55, 0, 13.7);
    grp.add(podium);

    // 竖屏（案例轮播）
    const caseTex = texCanvas(760, 1320, function (g, w, h) {
      g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ED957'; g.font = '400 20px ' + FONT;
      g.fillText('ROSMOND  ·  CASES', 44, 66);
      g.fillStyle = '#fff'; g.font = '600 44px ' + FONT;
      g.fillText('央国企案例', 42, 126);
      g.fillStyle = '#9BEF6F'; g.font = '400 20px ' + FONT;
      g.fillText('8 大行业 · 60%+ 央国企客户', 44, 164);
      const cases = ['某港口安全生产平台', '中建八局智能管控平台', '国家电网公文智能写作', '国机集团 AI 服务平台', '淮安中天钢铁问答问数', '潮玩产线视觉质检', '长春金属矿山 AI 设计', '医疗语音报告生成'];
      cases.forEach(function (c, i) {
        const y = 210 + i * 124;
        g.fillStyle = 'rgba(255,255,255,.05)';
        roundRect(g, 42, y, w - 84, 100, 8); g.fill();
        g.fillStyle = '#7ED957'; g.font = '500 18px ' + FONT;
        g.fillText('0' + (i + 1), 62, y + 34);
        g.fillStyle = '#EAF3EC'; g.font = '400 22px ' + FONT;
        g.fillText(c, 100, y + 40);
        g.fillStyle = 'rgba(233,242,236,.35)'; g.font = '400 15px ' + FONT;
        g.fillText(['AI 视觉 + 大模型', '多源数据融合', '行业大模型微调', '智能体编排', 'RAG 知识库', '小样本视觉训练', '物理仿真 + AI', '语音识别 + 合规'][i], 100, y + 70);
      });
    });
    const kiosk = makeScreen(1.0, 1.85, caseTex, { depth: 0.08 });
    kiosk.position.set(24.35, 0.9, 15.6);
    kiosk.rotation.y = -Math.PI / 2;
    grp.add(kiosk);
    // 支架
    grp.add(box(0.5, 0.06, 0.5, MAT.dark, 24.55, 0, 15.6));

    // 墙面品牌字
    const brand = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({
      map: texCanvas(1024, 256, function (g, w, h) {
        g.fillStyle = '#0B3B2A'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#7ED957'; g.font = '600 52px ' + FONT;
        g.fillText('南京罗斯蒙德信息科技有限公司', 44, 100);
        g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '400 24px ' + FONT;
        g.fillText('麦麦科技集团 · 人工智能事业群  ·  AI 能力中枢', 46, 150);
        g.fillStyle = '#9BEF6F'; g.font = '400 20px ' + FONT;
        g.fillText('NANJING ROSMOND INFORMATION TECHNOLOGY CO., LTD.', 46, 194);
      })
    }));
    brand.scale.set(3.6, 0.9, 1);
    brand.position.set(26.1, 2.62, D - 0.36);
    brand.rotation.y = Math.PI;
    grp.add(brand);
  }

  /* ---------- 动线 ---------- */
  function buildRoute() {
    routeGroup = new THREE.Group();
    hall.add(routeGroup);

    const pts = S.route.map(function (p) { return new THREE.Vector3(p[0], 0.04, p[1]); });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 400, 0.035, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x38C15A, transparent: true, opacity: 0.30, depthWrite: false })
    );
    routeGroup.add(tube);

    // 方向箭头
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.55, depthWrite: false });
    const N = 26;
    for (let i = 1; i < N; i++) {
      const t = i / N;
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t);
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 3), arrowMat);
      arrow.position.copy(p);
      arrow.rotation.x = Math.PI / 2;
      arrow.rotation.z = -Math.atan2(tg.z, tg.x) + Math.PI / 2;
      arrow.position.y = 0.05;
      routeGroup.add(arrow);
    }

    // 站点圆牌
    S.stations.forEach(function (st, i) {
      const p = new THREE.Vector3(st.cam[0], 0.05, st.cam[1]);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.4, 36),
        new THREE.MeshBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(p);
      routeGroup.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.33, 36),
        new THREE.MeshBasicMaterial({ color: 0x0B3B2A, transparent: true, opacity: 0.55 }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.copy(p); disc.position.y = 0.048;
      routeGroup.add(disc);
      const num = makeTextSprite(st.no, '#B7F58F');
      num.scale.set(0.36, 0.12, 1);
      num.rotation.x = -Math.PI / 2;
      num.position.copy(p);
      num.position.y = 0.07;
      routeGroup.add(num);
    });
  }

  /* ---------- 灯光 ---------- */
  function buildLights(scene) {
    const amb = new THREE.AmbientLight(0xFFFFFF, 0.18);
    scene.add(amb);
    const hemi = new THREE.HemisphereLight(0xF2F5F0, 0x9A958A, 0.24);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xFFF8EC, 1.05);
    key.position.set(11, 24, 15);
    key.target.position.set(0, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -17;
    key.shadow.camera.right = 17;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 60;
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0;
    key.shadow.radius = 1.5;
    scene.add(key);
    scene.add(key.target);

    const fill1 = new THREE.PointLight(0xFFF2D8, 0.30, 18, 2);
    fill1.position.set(7, 2.7, 12);
    scene.add(fill1);
    const fill2 = new THREE.PointLight(0xFFE8B8, 0.30, 16, 2);
    fill2.position.set(21, 2.7, 8);
    scene.add(fill2);
    const fill3 = new THREE.PointLight(0xDFF6E4, 0.28, 16, 2);
    fill3.position.set(24, 2.6, 2.5);
    scene.add(fill3);
    const fill4 = new THREE.PointLight(0xFFF3D8, 0.26, 14, 2);
    fill4.position.set(15, 2.7, 3);
    scene.add(fill4);
    const fill5 = new THREE.PointLight(0xFFEFD6, 0.26, 12, 2);
    fill5.position.set(13, 2.7, 15);
    scene.add(fill5);
  }

  /* ---------- 热点标签 ---------- */
  function collectHotspots() {
    return [
      { pos: [13.45, 2.6, 13.2], text: '品牌主墙', sub: 'AI + 农业 · 3.6m' },
      { pos: [6.9, 3.15, 16.15], text: 'LED 主屏', sub: '7.2 × 3.0m' },
      { pos: [0.34, 2.85, 7.15], text: '发展历程', sub: '5m 发光时间轴' },
      { pos: [3.3, 3.25, 0.4], text: '集团布局', sub: '1+4+10+N' },
      { pos: [9.5, 3.3, 0.4], text: '作物大模型', sub: '20+/300+/2000+' },
      { pos: [15.35, 3.4, 0.4], text: '迈智模 / 迈智眸', sub: '双产品引擎' },
      { pos: [23.6, 3.4, 2.4], text: '具身智能训练场', sub: '采集—训练—验证' },
      { pos: [26.15, 2.9, 8.7], text: '数字沙盘', sub: '3.6m 三大场景' },
      { pos: [27.9, 2.75, 13.6], text: '集团关系树', sub: '集团 → AI 事业群' },
      { pos: [20.9, 2.9, 14.2], text: '洽谈区', sub: '生态合作墙' }
    ];
  }

  /* =========================================================
     对外接口
     ========================================================= */
  function build(scene, groups) {
    root = new THREE.Group();
    root.position.set(-W / 2, 0, -D / 2);
    scene.add(root);

    hall = new THREE.Group();
    root.add(hall);
    ceilGroup = new THREE.Group();
    nearGroup = new THREE.Group();
    furnGroup = new THREE.Group();
    routeGroup = new THREE.Group();

    initMaterials();
    buildArchitecture();
    buildExhibits();
    buildRoute();
    buildLights(scene);

    root.add(ceilGroup);
    root.add(nearGroup);
    root.add(furnGroup);
    root.add(routeGroup);

    return {
      ceil: ceilGroup,
      ceilPanel: ceilPanel,
      near: nearGroup,
      columns: columnGroup,
      furn: furnGroup,
      route: routeGroup,
      hotspots: collectHotspots(),
      update: function (t, dt) {
        for (let i = 0; i < dynamic.length; i++) dynamic[i].fn(t, dt);
      }
    };
  }

  return { build: build };
})();
