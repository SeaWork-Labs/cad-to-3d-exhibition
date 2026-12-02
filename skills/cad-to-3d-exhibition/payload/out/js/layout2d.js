/* ===========================================================
   layout2d.js — 2D 平面布局图（含尺寸标注、动线、柱位、门洞）
   纯 Canvas 绘制，尺寸单位 mm，按 dpi 缩放
   =========================================================== */
window.HallLayout = (function () {
  const S = window.SHOWROOM;

  function draw(canvas) {
    const W = S.W, D = S.D;
    const MAXW = Math.min(window.innerWidth - 96, 1180);
    const scale = MAXW / (W + 3.4);            // 留标注边距
    const pad = 70;
    const cw = Math.round((W + 3.4) * scale);
    const ch = Math.round((D + 2.6) * scale);
    const dpr = window.devicePixelRatio || 1;

    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';

    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);

    // 背景
    g.fillStyle = '#0C1A14';
    g.fillRect(0, 0, cw, ch);

    const ox = pad / 2 + 1.4 * scale;   // 原点（图纸西南角）
    const oy = ch - pad / 2;
    const X = function (x) { return ox + x * scale; };
    const Y = function (z) { return oy - z * scale; };

    // 网格（1m）
    g.strokeStyle = 'rgba(255,255,255,0.045)';
    g.lineWidth = 1;
    for (var gx = 0; gx <= W; gx += 1) { g.beginPath(); g.moveTo(ox + gx * scale, oy); g.lineTo(ox + gx * scale, oy - D * scale); g.stroke(); }
    for (var gz = 0; gz <= D; gz += 1) { g.beginPath(); g.moveTo(ox, oy - gz * scale); g.lineTo(ox + W * scale, oy - gz * scale); g.stroke(); }


    // ---- 分区填充 ----
    S.zones.forEach(function (z) {
      g.fillStyle = z.color + '4D';
      g.fillRect(X(z.x1), Y(z.z2), (z.x2 - z.x1) * scale, (z.z2 - z.z1) * scale);
      // 编号圆
      g.beginPath();
      g.arc(X(z.x1) + 17, Y(z.z2) + 17, 11, 0, Math.PI * 2);
      g.fillStyle = 'rgba(126,217,87,0.9)';
      g.fill();
      g.fillStyle = '#06110D';
      g.font = '600 10px Helvetica,Arial,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(z.no, X(z.x1) + 17, Y(z.z2) + 17.5);
      // 名称
      g.fillStyle = 'rgba(240,246,242,0.78)';
      g.font = '11.5px "PingFang SC","Microsoft YaHei",sans-serif';
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(z.name.split(' · ')[0], X(z.x1) + 34, Y(z.z2) + 11);
    });

    // ---- 墙体 ----
    g.strokeStyle = 'rgba(240,246,242,0.95)';
    g.lineWidth = 3.2;
    g.strokeRect(X(0), Y(D), W * scale, D * scale);

    // ---- 内部分隔线（实测轴网） ----
    g.strokeStyle = 'rgba(232,239,234,0.14)';
    g.lineWidth = 1;
    g.setLineDash([5, 5]);
    [15.95, 19.85].forEach(function (x) {
      g.beginPath(); g.moveTo(X(x), Y(0)); g.lineTo(X(x), Y(D)); g.stroke();
    });
    [4.40, 7.74].forEach(function (z) {
      g.beginPath(); g.moveTo(X(0), Y(z)); g.lineTo(X(W), Y(z)); g.stroke();
    });
    g.setLineDash([]);

    // ---- 柱位（800×800） ----
    S.columns.forEach(function (c) {
      g.fillStyle = 'rgba(232,230,223,0.9)';
      g.fillRect(X(c.x - c.w / 2), Y(c.z + c.d / 2), c.w * scale, c.d * scale);
    });

    // ---- 入口玻璃门 ----
    const e = S.entry;
    g.strokeStyle = '#7ED957';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(X(0.08), Y(e.z1)); g.lineTo(X(0.08), Y(e.z2)); g.stroke();
    // 开门弧线
    g.strokeStyle = 'rgba(126,217,87,0.5)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(X(0.08), Y(e.z1), (e.z2 - e.z1) * scale * 0.5, -Math.PI / 2, 0);
    g.stroke();
    g.fillStyle = '#7ED957';
    g.font = '10px "PingFang SC",sans-serif';
    g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText('玻璃自动门', X(-0.25), Y((e.z1 + e.z2) / 2));

    // ---- 参观动线 ----
    g.strokeStyle = 'rgba(126,217,87,0.85)';
    g.lineWidth = 1.8;
    g.setLineDash([7, 5]);
    g.beginPath();
    S.route.forEach(function (p, i) {
      if (i === 0) g.moveTo(X(p[0]), Y(p[1]));
      else g.lineTo(X(p[0]), Y(p[1]));
    });
    g.stroke();
    g.setLineDash([]);
    // 站点编号
    g.font = '600 9.5px Helvetica,Arial,sans-serif';
    S.stations.forEach(function (st, i) {
      const cx = X(st.cam[0]), cy = Y(st.cam[1]);
      g.beginPath(); g.arc(cx, cy, 10, 0, Math.PI * 2);
      g.fillStyle = '#0A1611'; g.fill();
      g.strokeStyle = '#7ED957'; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = '#7ED957'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(i + 1), cx, cy + 0.5);
    });

    // ---- 尺寸标注 ----
    g.strokeStyle = 'rgba(232,239,234,0.3)';
    g.fillStyle = 'rgba(232,239,234,0.66)';
    g.lineWidth = 0.9;
    g.font = '10.5px Helvetica,Arial,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';

    // 总长（下侧）
    const dyb = ch - 22;
    g.beginPath();
    g.moveTo(X(0), dyb); g.lineTo(X(W), dyb);
    g.moveTo(X(0), dyb - 5); g.lineTo(X(0), dyb + 5);
    g.moveTo(X(W), dyb - 5); g.lineTo(X(W), dyb + 5);
    g.stroke();
    g.fillText('28550', X(W / 2), dyb);

    // 总宽（左侧）
    const dxl = 26;
    g.beginPath();
    g.moveTo(dxl, Y(0)); g.lineTo(dxl, Y(D));
    g.moveTo(dxl - 5, Y(0)); g.lineTo(dxl + 5, Y(0));
    g.moveTo(dxl - 5, Y(D)); g.lineTo(dxl + 5, Y(D));
    g.stroke();
    g.save();
    g.translate(dxl, Y(D / 2));
    g.rotate(-Math.PI / 2);
    g.fillText('11900', 0, 0);
    g.restore();

    // 分段尺寸（上侧）
    const dyt = Y(D) - 22;
    const segs = [[0, 15.95, '15950'], [15.95, 19.85, '3900'], [19.85, 28.55, '8700']];
    segs.forEach(function (s) {
      g.beginPath();
      g.moveTo(X(s[0]), dyt); g.lineTo(X(s[1]), dyt);
      g.moveTo(X(s[0]), dyt - 4); g.lineTo(X(s[0]), dyt + 4);
      g.moveTo(X(s[1]), dyt - 4); g.lineTo(X(s[1]), dyt + 4);
      g.stroke();
      g.fillText(s[2], X((s[0] + s[1]) / 2), dyt);
    });

    // ---- 展项（严格按图纸标注坐标） ----
    const zc = {};
    S.zones.forEach(function (z) { zc[z.no] = z.color; });
    S.exhibits.forEach(function (ex) {
      const w = Math.max((ex.w || 1.1) * scale, 9);
      const d = Math.max((ex.d || 0.6) * scale, 7);
      const cx = X(ex.x), cy = Y(ex.z);
      const col = zc[ex.zone] || '#7ED957';
      g.fillStyle = col + 'CC';
      g.strokeStyle = 'rgba(6,17,13,0.85)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.rect(cx - w / 2, cy - d / 2, w, d);
      g.fill(); g.stroke();
      // 名称
      g.fillStyle = 'rgba(236,244,240,0.82)';
      g.font = '7px "PingFang SC","Microsoft YaHei",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillText(ex.name, cx, cy + d / 2 + 1.2);
    });

    // 分区净尺寸（区内右上角）
    g.font = '9.5px Helvetica,Arial,sans-serif';
    g.fillStyle = 'rgba(232,239,234,0.34)';
    g.textAlign = 'right'; g.textBaseline = 'top';
    S.zones.forEach(function (z) {
      const w = Math.round((z.x2 - z.x1) * 1000 / 10) * 10;
      const d = Math.round((z.z2 - z.z1) * 1000 / 10) * 10;
      g.fillText(w + ' × ' + d, X(z.x2) - 8, Y(z.z2) + 10);
    });

    // ---- 图例 / 标题 ----
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(232,239,234,0.9)';
    g.font = '600 13px "PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText('平面布局 · 尺寸单位 mm', 26, ch - 6);
    g.fillStyle = 'rgba(232,239,234,0.4)';
    g.font = '10.5px "PingFang SC",sans-serif';
    g.textAlign = 'right';
    g.fillText('面积 320 ㎡ · 层高 3600 · 吊顶 3050 · 无结构柱 · 图纸还原 · 展项 31 件', cw - 26, ch - 6);

    // 指北针
    const nx = cw - 52, ny = 44;
    g.strokeStyle = 'rgba(126,217,87,0.6)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(nx, ny, 13, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(nx, ny - 10); g.lineTo(nx - 4.5, ny + 6); g.lineTo(nx, ny + 2); g.lineTo(nx + 4.5, ny + 6); g.closePath();
    g.fillStyle = 'rgba(126,217,87,0.85)'; g.fill();
    g.fillStyle = 'rgba(232,239,234,0.5)';
    g.font = '9px Helvetica,Arial,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillText('N', nx, ny + 15);

    return canvas;
  }

  function exportPNG() {
    const c = document.createElement('canvas');
    draw(c);
    const a = document.createElement('a');
    a.download = '展厅平面布局图.png';
    a.href = c.toDataURL('image/png');
    a.click();
  }

  return { draw: draw, exportPNG: exportPNG };
})();
