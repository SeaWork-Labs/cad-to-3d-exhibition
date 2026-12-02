/* ===========================================================
   layout2d.js — 2D 平面布局图（带尺寸、动线、图例、图签）
   =========================================================== */
window.Layout2D = (function () {
  let cv, ctx, S, visible = false, dpr = 1;
  let scale = 1, ox = 0, oy = 0;

  const FONT = "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif";
  const GREEN = '#38C15A';
  const GREEN_D = '#0B3B2A';
  const INK = '#26332C';

  function init(canvas, data) {
    cv = canvas; ctx = cv.getContext('2d'); S = data;
    resize();
  }

  function resize() {
    if (!cv) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.floor(window.innerWidth * dpr);
    cv.height = Math.floor(window.innerHeight * dpr);
    if (visible) draw();
  }

  function show(v) {
    visible = v;
    cv.classList.toggle('show', v);
    if (v) draw();
  }

  function px(x) { return ox + x * scale; }
  function py(z) { return oy + z * scale; }

  function line(x1, y1, x2, y2, color, w, dash) {
    ctx.save();
    ctx.strokeStyle = color || INK;
    ctx.lineWidth = w || 1;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }
  function rect(x, y, w, h, fill, stroke, lw) {
    ctx.save();
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.strokeRect(x, y, w, h); }
    ctx.restore();
  }

  function draw() {
    const cw = window.innerWidth, ch = window.innerHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#F7F8F4';
    ctx.fillRect(0, 0, cw, ch);

    const padL = 300, padR = 344, padT = 196, padB = 156;
    const aw = cw - padL - padR, ah = ch - padT - padB;
    scale = Math.min(aw / (S.W + 3.4), ah / (S.D + 3.6));
    ox = padL + (aw - S.W * scale) / 2;
    oy = padT + (ah - S.D * scale) / 2;

    drawTitle(cw);
    drawGrid(cw, ch);
    drawZones();
    drawWalls();
    drawColumns();
    drawFurniture();
    drawRoute();
    drawDimensions();
    drawLegend();
    drawCompass(cw);
    drawTitleBlock(cw, ch);
  }

  function drawTitle(cw) {
    ctx.fillStyle = GREEN;
    ctx.fillRect(300, 40, 4, 40);
    ctx.fillStyle = GREEN_D;
    ctx.font = '700 25px ' + FONT;
    ctx.fillText('麦麦科技集团 · 智慧农业人工智能展厅', 318, 66);
    ctx.fillStyle = 'rgba(11,59,42,.55)';
    ctx.font = '400 12.5px ' + FONT;
    ctx.fillText('平面布局图  FLOOR PLAN ｜ 展厅区域 320 ㎡ ｜ 外轮廓 28 550 × 16 500 mm ｜ 层高 3 600 mm', 318, 90);
    ctx.fillStyle = 'rgba(11,59,42,.34)';
    ctx.font = '400 11px ' + FONT;
    ctx.fillText('依据 CAD《展厅 CAD 布局图与尺寸》绘制  ·  比例 1:100  ·  单位 mm  ·  图纸编号 MM-HALL-01', 318, 110);
  }

  function drawGrid(cw, ch) {
    ctx.save();
    ctx.strokeStyle = 'rgba(11,59,42,.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < cw; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke(); }
    for (let y = 0; y < ch; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke(); }
    ctx.restore();
  }

  function drawZones() {
    S.zones.forEach(function (z) {
      const x = px(z.x1), y = py(z.z1), w = (z.x2 - z.x1) * scale, h = (z.z2 - z.z1) * scale;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = z.color;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      ctx.strokeStyle = 'rgba(11,59,42,.13)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);

      // 编号
      ctx.fillStyle = GREEN;
      ctx.font = '700 10px ' + FONT;
      ctx.fillText(z.no, x + 9, y + 16);

      // 名称
      const short = z.name.split(' · ')[0];
      ctx.fillStyle = z.text;
      ctx.font = '600 11.5px ' + FONT;
      ctx.fillText(short, x + 26, y + 16);

      // 面积
      const area = Math.round((z.x2 - z.x1) * (z.z2 - z.z1));
      ctx.fillStyle = 'rgba(11,59,42,.45)';
      ctx.font = '400 9.5px ' + FONT;
      ctx.fillText(area + ' ㎡', x + 9, y + 30);
    });
  }

  function drawWalls() {
    const t = 0.26 * scale;
    ctx.fillStyle = '#2E3A33';
    // 外墙
    ctx.fillRect(px(0) - t / 2, py(0) - t / 2, S.W * scale + t, t);                 // 北
    ctx.fillRect(px(0) - t / 2, py(S.D) - t / 2, (12.30) * scale + t, t);           // 南左
    ctx.fillRect(px(14.60), py(S.D) - t / 2, (S.W - 14.60) * scale, t);             // 南右
    ctx.fillRect(px(0) - t / 2, py(0), t, S.D * scale);                             // 西
    ctx.fillRect(px(S.W) - t / 2, py(0), t, S.D * scale);                           // 东

    // 设备间
    ctx.fillRect(px(2.05) - 1.5, py(10.28), 3, (S.D - 10.28) * scale);
    ctx.fillRect(px(0), py(10.28) - 1.5, 2.05 * scale, 3);
    ctx.save();
    ctx.fillStyle = 'rgba(11,59,42,.06)';
    ctx.fillRect(px(0.2), py(10.5), (1.85) * scale, (S.D - 10.7) * scale);
    ctx.strokeStyle = 'rgba(11,59,42,.22)';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(px(0.2), py(10.5), (1.85) * scale, (S.D - 10.7) * scale);
    ctx.restore();
    ctx.fillStyle = 'rgba(11,59,42,.45)';
    ctx.font = '400 9px ' + FONT;
    ctx.save();
    ctx.translate(px(1.1), py(13.4));
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('设备 / 茶水间', 0, 0);
    ctx.restore();

    // 入口门洞 + 前室
    ctx.fillStyle = '#F7F8F4';
    ctx.fillRect(px(12.30), py(S.D) - t / 2 - 1, (14.60 - 12.30) * scale, t + 2);
    // 自动门符号
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px(12.35), py(S.D));
    ctx.lineTo(px(13.45), py(S.D));
    ctx.moveTo(px(13.45), py(S.D));
    ctx.lineTo(px(14.55), py(S.D));
    ctx.stroke();
    // 前室
    ctx.save();
    ctx.strokeStyle = 'rgba(11,59,42,.35)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px(11.75), py(S.D), 3.4 * scale, 2.75 * scale);
    ctx.restore();
    ctx.fillStyle = 'rgba(11,59,42,.5)';
    ctx.font = '400 9.5px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('前厅 / 缓冲', px(13.45), py(S.D + 1.6));
    ctx.fillStyle = GREEN;
    ctx.font = '600 9.5px ' + FONT;
    ctx.fillText('玻璃自动门 2 200', px(13.45), py(S.D - 0.55));
    ctx.textAlign = 'left';

    // 玻璃隔断（具身训练场）
    ctx.save();
    ctx.strokeStyle = 'rgba(47,120,160,.6)';
    ctx.setLineDash([8, 4]);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px(19.85), py(0.95), (27.4 - 19.85) * scale, (4.15 - 0.95) * scale);
    ctx.restore();

    // 品牌墙
    ctx.fillStyle = GREEN_D;
    ctx.fillRect(px(11.6), py(13.1) - 2.5, 3.7 * scale, 5);
    // 演讲区 LED
    ctx.fillStyle = '#1E4536';
    ctx.fillRect(px(3.3), py(16.05) - 3, 7.2 * scale, 6);
  }

  function drawColumns() {
    S.columns.forEach(function (c) {
      rect(px(c.x - c.w / 2), py(c.z - c.d / 2), c.w * scale, c.d * scale, '#2E3A33', '#0B3B2A', 1);
    });
  }

  function drawFurniture() {
    const st = '#7C8D83';
    ctx.save();
    ctx.strokeStyle = st;
    ctx.lineWidth = 1;

    // 演讲区座椅
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 8; c++) {
        const x = 4.05 + c * 0.72, z = 11.35 + r * 0.95;
        rect(px(x - 0.24), py(z - 0.22), 0.48 * scale, 0.44 * scale, '#FFFFFF', st, 0.8);
      }
    }
    // 舞台
    rect(px(3.0), py(14.9), 7.6 * scale, 1.3 * scale, 'rgba(11,59,42,.08)', GREEN_D, 1);
    ctx.fillStyle = 'rgba(11,59,42,.5)';
    ctx.font = '400 9px ' + FONT;
    ctx.fillText('舞台', px(6.4), py(15.7));
    // 讲台
    rect(px(9.0), py(14.75), 0.7 * scale, 0.5 * scale, '#fff', st, 0.8);

    // 接待台
    rect(px(15.5), py(14.95), 2.1 * scale, 0.72 * scale, '#fff', st, 0.9);
    // 沙盘
    rect(px(24.4), py(7.2), 3.5 * scale, 3.0 * scale, 'rgba(224,180,92,.35)', '#B08A44', 1.2);
    ctx.fillStyle = '#6B5624';
    ctx.font = '600 9.5px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('数字沙盘 3 500 × 3 000', px(26.15), py(8.85));
    ctx.textAlign = 'left';

    // 洽谈沙发
    rect(px(18.9), py(12.55), 0.85 * scale, 2.1 * scale, '#fff', st, 0.9);
    rect(px(22.1), py(12.55), 0.85 * scale, 2.1 * scale, '#fff', st, 0.9);
    rect(px(20.35), py(13.25), 1.2 * scale, 0.7 * scale, 'rgba(194,161,115,.5)', '#A98B5E', 0.9);

    // 产品台
    rect(px(14.0), py(1.65), 2.7 * scale, 1.0 * scale, '#fff', st, 0.9);
    // 罗斯展台
    rect(px(24.8), py(13.1), 1.5 * scale, 1.2 * scale, '#fff', st, 0.9);

    // 机器人
    ctx.beginPath(); ctx.arc(px(23.3), py(2.45), 0.42 * scale, 0, 6.283);
    ctx.fillStyle = 'rgba(56,193,90,.3)'; ctx.fill();
    ctx.strokeStyle = GREEN; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#1F6B41';
    ctx.font = '500 8.5px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('人形机器人', px(23.3), py(2.45) + 3);
    ctx.textAlign = 'left';

    // 机械臂
    [[21.1, 1.75], [26.3, 3.2]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(px(p[0]), py(p[1]), 0.26 * scale, 0, 6.283);
      ctx.fillStyle = 'rgba(11,59,42,.12)'; ctx.fill();
      ctx.strokeStyle = st; ctx.stroke();
    });

    // 展柜
    rect(px(0.6), py(8.6), 1.7 * scale, 0.62 * scale, '#fff', st, 0.8);
    // 绿植
    [[18.4, 15.6], [23.5, 15.7], [18.2, 12.0], [23.6, 12.1], [17.95, 11.85]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(px(p[0]), py(p[1]), 0.24 * scale, 0, 6.283);
      ctx.fillStyle = 'rgba(47,122,76,.22)'; ctx.fill();
      ctx.strokeStyle = 'rgba(47,122,76,.5)'; ctx.stroke();
    });

    ctx.restore();
  }

  function drawRoute() {
    const pts = S.route.map(function (p) { return [px(p[0]), py(p[1])]; });
    ctx.save();
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([9, 6]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 箭头
    for (let i = 4; i < pts.length - 2; i += 5) {
      const a = pts[i], b = pts[i + 1];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.save();
      ctx.translate(b[0], b[1]);
      ctx.rotate(ang);
      ctx.fillStyle = GREEN;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-9, -4.2); ctx.lineTo(-9, 4.2);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // 站点
    S.stations.forEach(function (s) {
      const x = px(s.cam[0]), y = py(s.cam[1]);
      ctx.beginPath(); ctx.arc(x, y, 10, 0, 6.283);
      ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = GREEN_D;
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(String(parseInt(s.no, 10)), x, y + 3.2);
      ctx.textAlign = 'left';
    });
    ctx.restore();
  }

  function tick(x1, y1, x2, y2) {
    // 45 度尺寸界线小斜线
    const ang = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 4;
    const len = 6;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * len, cy - Math.sin(ang) * len);
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }

  function dimH(x1, x2, y, text, color) {
    ctx.save();
    ctx.strokeStyle = color || 'rgba(11,59,42,.55)';
    ctx.fillStyle = color || 'rgba(11,59,42,.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, y); ctx.lineTo(x2, y);
    // 端部竖线
    ctx.moveTo(x1, y - 6); ctx.lineTo(x1, y + 6);
    ctx.moveTo(x2, y - 6); ctx.lineTo(x2, y + 6);
    ctx.stroke();
    tick(x1, y, x2, y);
    ctx.font = '500 10.5px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    const w = ctx.measureText(text).width + 12;
    ctx.fillRect((x1 + x2) / 2 - w / 2, y - 15, w, 14);
    ctx.fillStyle = color || '#3E5148';
    ctx.fillText(text, (x1 + x2) / 2, y - 4);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function dimV(y1, y2, x, text, color) {
    ctx.save();
    ctx.strokeStyle = color || 'rgba(11,59,42,.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y1); ctx.lineTo(x, y2);
    ctx.moveTo(x - 6, y1); ctx.lineTo(x + 6, y1);
    ctx.moveTo(x - 6, y2); ctx.lineTo(x + 6, y2);
    ctx.stroke();
    tick(x, y1, x, y2);
    ctx.translate(x, (y1 + y2) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.font = '500 10.5px ' + FONT;
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = '#F7F8F4';
    ctx.fillRect(-w / 2, -7, w, 14);
    ctx.fillStyle = color || '#3E5148';
    ctx.fillText(text, 0, 4);
    ctx.restore();
  }

  function drawDimensions() {
    const top = py(0) - 44;
    dimH(px(0), px(S.W), top, '28 550');
    dimV(py(0), py(S.D), px(0) - 46, '16 500');

    // 底部开间（CAD：8000 / 9450 / 8800）
    const by = py(S.D) + 62;
    dimH(px(0), px(8.0), by, '8 000');
    dimH(px(8.0), px(17.45), by, '9 450');
    dimH(px(17.45), px(S.W), by, '11 100');

    // 顶部柱距（CAD：7250 / 7900 / 7900）
    const ty = py(0) - 78;
    dimH(px(2.0), px(9.25), ty, '7 250', 'rgba(56,193,90,.75)');
    dimH(px(9.25), px(17.15), ty, '7 900', 'rgba(56,193,90,.75)');
    dimH(px(17.15), px(25.05), ty, '7 900', 'rgba(56,193,90,.75)');
    dimH(px(25.05), px(S.W), ty, '3 500', 'rgba(56,193,90,.75)');

    // 主要分区尺寸
    dimV(py(9.7), py(16.3), px(2.4) - 16, '6 600');
    dimH(px(2.4), px(10.7), py(9.7) - 14, '8 200');
    dimH(px(18.4), px(S.W), py(0.4) - 12, '9 750', 'rgba(56,193,90,.8)');
    dimH(px(21.1), px(S.W), py(6.0) - 12, '7 050', 'rgba(56,193,90,.8)');
  }

  function drawLegend() {
    const x = 64, y = window.innerHeight - 128;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.strokeStyle = 'rgba(11,59,42,.12)';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, 250, 86);
    ctx.strokeRect(x, y, 250, 86);

    ctx.fillStyle = GREEN_D;
    ctx.font = '600 10px ' + FONT;
    ctx.fillText('图例 LEGEND', x + 12, y + 18);

    ctx.strokeStyle = GREEN; ctx.lineWidth = 2.2; ctx.setLineDash([8, 5]);
    ctx.beginPath(); ctx.moveTo(x + 12, y + 32); ctx.lineTo(x + 40, y + 32); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(11,59,42,.6)'; ctx.font = '400 9.5px ' + FONT;
    ctx.fillText('领导参观动线 / 10 个故事站点', x + 48, y + 35);

    ctx.fillStyle = 'rgba(56,193,90,.35)'; ctx.strokeStyle = GREEN; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x + 22, y + 50, 6, 0, 6.283); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(11,59,42,.6)';
    ctx.fillText('站点编号（对应右侧讲解）', x + 48, y + 53);

    ctx.strokeStyle = '#2E3A33'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 12, y + 67); ctx.lineTo(x + 40, y + 67); ctx.stroke();
    ctx.fillStyle = 'rgba(11,59,42,.6)';
    ctx.fillText('墙体（240mm）', x + 48, y + 70);

    ctx.strokeStyle = 'rgba(47,120,160,.7)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 150, y + 32); ctx.lineTo(x + 178, y + 32); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(11,59,42,.6)';
    ctx.fillText('玻璃隔断', x + 186, y + 35);

    ctx.strokeStyle = '#7C8D83'; ctx.lineWidth = 1;
    ctx.strokeRect(x + 153, y + 42, 22, 14);
    ctx.fillStyle = 'rgba(11,59,42,.6)';
    ctx.fillText('家具 / 展台', x + 186, y + 53);

    ctx.fillStyle = '#2E3A33';
    ctx.fillRect(x + 156, y + 62, 16, 12);
    ctx.fillStyle = 'rgba(11,59,42,.6)';
    ctx.fillText('结构柱', x + 186, y + 72);
    ctx.restore();
  }

  function drawCompass(cw) {
    const cx = cw - 92, cy = 182;
    ctx.save();
    ctx.strokeStyle = 'rgba(11,59,42,.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, 6.283); ctx.stroke();
    ctx.fillStyle = GREEN_D;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 17); ctx.lineTo(cx - 5, cy + 3); ctx.lineTo(cx + 5, cy + 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = GREEN;
    ctx.font = '700 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - 25);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  function drawTitleBlock(cw, ch) {
    const w = 300, h = 92, x = cw - w - 52, y = ch - h - 108;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = 'rgba(11,59,42,.35)';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(11,59,42,.12)';
    ctx.beginPath();
    ctx.moveTo(x, y + 30); ctx.lineTo(x + w, y + 30);
    ctx.moveTo(x, y + 60); ctx.lineTo(x + w, y + 60);
    ctx.moveTo(x + 150, y + 30); ctx.lineTo(x + 150, y + h);
    ctx.stroke();

    ctx.fillStyle = GREEN_D;
    ctx.font = '700 12px ' + FONT;
    ctx.fillText('麦麦科技集团', x + 12, y + 20);
    ctx.fillStyle = 'rgba(11,59,42,.5)';
    ctx.font = '400 9px ' + FONT;
    ctx.fillText('MAIMAI TECHNOLOGY GROUP', x + 12, y + 40);

    ctx.fillStyle = GREEN_D;
    ctx.font = '600 10px ' + FONT;
    ctx.fillText('图名  展厅平面布局图', x + 12, y + 74);
    ctx.fillText('图号  MM-HALL-01', x + 12, y + 86);

    ctx.fillStyle = 'rgba(11,59,42,.6)';
    ctx.font = '400 9.5px ' + FONT;
    ctx.fillText('比例  1:100', x + 160, y + 44);
    ctx.fillText('面积  320 ㎡', x + 160, y + 56);
    ctx.fillText('日期  2026.10', x + 160, y + 76);
    ctx.fillText('阶段  方案设计', x + 160, y + 88);
    ctx.restore();
  }

  function exportPNG() {
    if (!visible) show(true);
    setTimeout(function () {
      const a = document.createElement('a');
      a.download = '麦麦科技展厅-平面布局图.png';
      a.href = cv.toDataURL('image/png');
      a.click();
    }, 260);
  }

  return { init: init, resize: resize, show: show, draw: draw, exportPNG: exportPNG };
})();
