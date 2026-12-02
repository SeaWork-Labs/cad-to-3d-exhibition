/* ===========================================================
   app.js — 渲染器 / 相机 / 视图 / 漫游 / 图层 / 解说
   =========================================================== */
(function () {
  const S = window.SHOWROOM;
  const W = S.W, D = S.D, H = S.H, CEIL = S.CEIL;

  let renderer, scene, camera, controls, hall;
  let clock, running = true;
  let view = 'overview';
  let stationIdx = 0;
  let playing = false, playT = 0;
  let dimG = null;
  let tween = null;

  const canvas = document.getElementById('scene');

  /* ---------------- 渲染器 ---------------- */
  function initRenderer() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setClearColor(0x08120E, 1);
  }

  /* ---------------- 相机 ---------------- */
  function initCamera() {
    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 240);
    camera.position.set(-9.5, 13.5, -13.0);
  }

  function initControls() {
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 1.6);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 2.5;
    controls.maxDistance = 60;
    controls.update();
  }

  /* ---------------- 尺寸标注（3D 中可见） ---------------- */
  function makeDimLabel(text, big) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 96);
    g.fillStyle = 'rgba(8,18,14,0.86)';
    const w = big ? 176 : 132;
    g.beginPath();
    g.roundRect ? g.roundRect(128 - w / 2, 22, w, 52, 10) : g.rect(128 - w / 2, 22, w, 52);
    g.fill();
    g.strokeStyle = 'rgba(126,217,87,0.7)'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#7ED957';
    g.font = '600 ' + (big ? 34 : 30) + 'px Helvetica,Arial,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 49);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    sp.scale.set(big ? 2.0 : 1.6, big ? 0.75 : 0.6, 1);
    sp.renderOrder = 20;
    return sp;
  }

  function buildDimensions() {
    const g = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({ color: 0x7ED957, transparent: true, opacity: 0.55 });
    const y = 0.03;
    const seg = function (x1, z1, x2, z2) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1 - W / 2, y, z1 - D / 2),
        new THREE.Vector3(x2 - W / 2, y, z2 - D / 2)
      ]);
      g.add(new THREE.Line(geo, mat));
    };
    const tick = function (x, z, along) {
      const t = 0.16;
      if (along === 'x') seg(x, z - t, x, z + t); else seg(x - t, z, x + t, z);
    };

    // 北侧总长 + 分段（吊在墙外 0.6m）
    const zN = -0.62;
    seg(0, zN, W, zN);
    tick(0, zN, 'x'); tick(W, zN, 'x');
    const lb1 = makeDimLabel('28550', true);
    lb1.position.set(0, 0.35, zN - D / 2);
    g.add(lb1);

    [[0, 8.52, '8520'], [8.52, 28.55, '20030']].forEach(function (s) {
      const zc = zN - 0.52;
      seg(s[0], zc, s[1], zc);
      tick(s[0], zc, 'x'); tick(s[1], zc, 'x');
      const l = makeDimLabel(s[2], false);
      l.position.set((s[0] + s[1]) / 2 - W / 2, 0.30, zc - D / 2);
      g.add(l);
    });

    // 西侧总宽
    const xW = -0.62;
    seg(xW, 0, xW, D);
    tick(xW, 0, 'z'); tick(xW, D, 'z');
    const lb2 = makeDimLabel('12650', true);
    lb2.position.set(xW - W / 2, 0.35, 0);
    g.add(lb2);

    // 南边界台阶：西段 11450、东段 12650（图纸实测阶梯）
    [[0, 11.45, '11450'], [11.45, 12.65, '1200']].forEach(function (s) {
      const xc = xW - 0.52;
      seg(xc, s[0], xc, s[1]);
      tick(xc, s[0], 'z'); tick(xc, s[1], 'z');
      const l = makeDimLabel(s[2], false);
      l.position.set(xc - W / 2, 0.30, (s[0] + s[1]) / 2 - D / 2);
      g.add(l);
    });

    // 入口净宽
    seg(0.02, S.entry.z1, -0.9, S.entry.z1);
    seg(0.02, S.entry.z2, -0.9, S.entry.z2);
    const le = makeDimLabel('2950', false);
    le.position.set(-0.75 - W / 2, 0.30, (S.entry.z1 + S.entry.z2) / 2 - D / 2);
    g.add(le);

    scene.add(g);
    return g;
  }

  /* ---------------- 视图切换 ---------------- */
  const VIEWS = {
    overview: { pos: [-9.5, 13.5, -13.0], tgt: [0, 1.0, 1.6], fov: 48 },
    top: { pos: [0, 34.0, 0.02], tgt: [0, 0, 0], fov: 34 },
    front: { pos: [0, 5.2, 21.0], tgt: [0, 1.6, 0], fov: 40 }
  };

  function setView(name, instant) {
    view = name;
    document.querySelectorAll('.view-btn').forEach(function (b) {
      b.classList.toggle('on', b.dataset.view === name);
    });
    if (controls) controls.enabled = (name !== 'walk');
    if (hall && hall.setCut) hall.setCut(name === 'front');

    if (name === 'walk') {
      goStation(stationIdx, instant);
      return;
    }
    const v = VIEWS[name];
    if (!v) return;
    if (instant) {
      camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
      camera.fov = v.fov; camera.updateProjectionMatrix();
      controls.target.set(v.tgt[0], v.tgt[1], v.tgt[2]);
      controls.update();
      return;
    }
    tween = {
      t: 0, dur: 1.1,
      from: { p: camera.position.clone(), f: camera.fov, t: controls.target.clone() },
      to: { p: new THREE.Vector3().fromArray(v.pos), f: v.fov, t: new THREE.Vector3().fromArray(v.tgt) }
    };
  }

  /* ---------------- 站点 ---------------- */
  function goStation(i, instant) {
    stationIdx = (i + S.stations.length) % S.stations.length;
    const st = S.stations[stationIdx];
    const pos = new THREE.Vector3(st.cam[0] - W / 2, st.h, st.cam[1] - D / 2);
    const tgt = new THREE.Vector3(st.look[0] - W / 2, st.lookH || Math.min(st.h + 0.15, 1.9), st.look[1] - D / 2);
    if (instant || view !== 'walk') {
      camera.position.copy(pos);
      camera.fov = 62; camera.updateProjectionMatrix();
      controls.target.copy(tgt);
      controls.update();
    } else {
      tween = {
        t: 0, dur: 0.85,
        from: { p: camera.position.clone(), f: camera.fov, t: controls.target.clone() },
        to: { p: pos, f: 62, t: tgt }
      };
    }
    updatePanel();
  }

  function updatePanel() {
    const st = S.stations[stationIdx];
    document.getElementById('stNo').textContent = st.no;
    document.getElementById('stZone').textContent = st.zone;
    document.getElementById('stTitle').textContent = st.title;
    document.getElementById('stText').innerHTML = st.text;
    document.getElementById('stMetrics').innerHTML = st.metrics.map(function (m) {
      return '<div class="metric"><b>' + m[0] + '</b><span>' + m[1] + '</span></div>';
    }).join('');
    document.getElementById('stCount').textContent = (stationIdx + 1 < 10 ? '0' : '') + (stationIdx + 1) + ' / ' + S.stations.length;
    document.getElementById('progressBar').style.width = ((stationIdx + 1) / S.stations.length * 100) + '%';
    Array.prototype.forEach.call(document.getElementById('storyTrack').children, function (el, i) {
      el.classList.toggle('on', i === stationIdx);
    });
    document.getElementById('btnPrev').disabled = stationIdx === 0;
    document.getElementById('btnNext').disabled = stationIdx === S.stations.length - 1;
  }

  /* ---------------- 交互绑定 ---------------- */
  function bindUI() {
    document.querySelectorAll('.view-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        playing = false;
        document.getElementById('playIco').textContent = '▶';
        setView(b.dataset.view);
      });
    });
    document.getElementById('btnPrev').addEventListener('click', function () { playing = false; document.getElementById('playIco').textContent = '▶'; if (view !== 'walk') setView('walk'); goStation(stationIdx - 1); });
    document.getElementById('btnNext').addEventListener('click', function () { playing = false; document.getElementById('playIco').textContent = '▶'; if (view !== 'walk') setView('walk'); goStation(stationIdx + 1); });
    document.getElementById('btnPlay').addEventListener('click', function () {
      playing = !playing;
      document.getElementById('playIco').textContent = playing ? '❚❚' : '▶';
      if (playing) {
        if (view !== 'walk') setView('walk', true);
        playT = 0;
      }
    });
    document.getElementById('swDim').addEventListener('change', function (e) { if (dimG) dimG.visible = e.target.checked; });
    document.getElementById('swRoute').addEventListener('change', function (e) { hall.setRoute(e.target.checked); });
    document.getElementById('swCeil').addEventListener('change', function (e) { hall.setCeil(e.target.checked); });
    document.getElementById('swFurn').addEventListener('change', function (e) { hall.setFurn(e.target.checked); });
    document.getElementById('swLabel').addEventListener('change', function (e) { hall.setLabels(e.target.checked); });

    // 2D
    const l2 = document.getElementById('layout2d');
    const lc = document.getElementById('layoutCanvas');
    document.getElementById('btnLayout2D').addEventListener('click', function () { openLayout2D(); });
    document.getElementById('btnCloseLayout').addEventListener('click', function () {
      l2.classList.remove('on');
    });
    document.getElementById('btnExport').addEventListener('click', function () {
      renderer.render(scene, camera);
      const a = document.createElement('a');
      a.download = '展厅三维效果图.png';
      a.href = renderer.domElement.toDataURL('image/png');
      a.click();
    });

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { if (view !== 'walk') setView('walk'); goStation(stationIdx + 1); }
      if (e.key === 'ArrowLeft') { if (view !== 'walk') setView('walk'); goStation(stationIdx - 1); }
      if (e.key === '1') setView('overview');
      if (e.key === '2') setView('top');
      if (e.key === '3') setView('front');
      if (e.key === '4') setView('walk');
    });

    bindPreset();
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (document.getElementById('layout2d').classList.contains('on')) {
      window.HallLayout.draw(document.getElementById('layoutCanvas'));
    }
  }

  /* ---------------- 循环 ---------------- */
  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();

    if (tween) {
      tween.t += dt;
      let k = Math.min(tween.t / tween.dur, 1);
      k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(tween.from.p, tween.to.p, k);
      controls.target.lerpVectors(tween.from.t, tween.to.t, k);
      camera.fov = tween.from.f + (tween.to.f - tween.from.f) * k;
      camera.updateProjectionMatrix();
      controls.update();
      if (k >= 1) tween = null;
    }

    // 自动漫游：每站停留 4.2s
    if (playing && !tween) {
      playT += dt;
      if (playT > 4.2) {
        playT = 0;
        if (stationIdx >= S.stations.length - 1) {
          playing = false;
          document.getElementById('playIco').textContent = '▶';
        } else {
          goStation(stationIdx + 1);
        }
      }
    }

    if (controls && controls.enabled) controls.update();
    renderer.render(scene, camera);
  }

  /* ---------------- 启动 ---------------- */
  function openLayout2D() {
    const l2 = document.getElementById('layout2d');
    const lc = document.getElementById('layoutCanvas');
    if (!l2 || !lc || !window.HallLayout) return;
    window.HallLayout.draw(lc);
    l2.classList.add('on');
  }

  function bindPreset() {
    let q;
    try { q = new URLSearchParams(location.search); } catch (err) { q = null; }
    window.__hall = {
      setView: setView, goStation: goStation, layout2d: openLayout2D,
      stations: function () { return S.stations.map(function (x) { return x.no + ' ' + x.title; }); }
    };
    if (!q) return;
    if (q.get('ui') === '0') {
      const app = document.getElementById('app');
      Array.prototype.forEach.call(app.children, function (el) {
        if (el.id !== 'stage' && el.id !== 'layout2d') el.style.display = 'none';
      });
      const lab = document.getElementById('labels');
      if (lab) lab.style.display = 'none';
    }
    if (q.get('ceil') === '0') hall.setCeil(false);
    if (q.get('route') === '0') hall.setRoute(false);
    if (q.get('furn') === '0') hall.setFurn(false);
    if (q.get('label') === '0') document.getElementById('swLabel').checked = false, hall.setLabels(false);
    const v = q.get('view');
    if (v) setView(v, true);
    const st = q.get('station');
    if (st !== null && st !== '') {
      if (v !== 'walk') setView('walk', true);
      goStation(parseInt(st, 10) || 0, true);
    }
    if (q.get('layout') === '1') openLayout2D();
    window.__hall.ready = true;
  }

  function init() {
    initRenderer();
    initCamera();
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x08120E, 34, 78);

    initControls();

    // 环境反射
    try {
      if (THREE.RoomEnvironment && THREE.PMREMGenerator) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const env = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
        scene.environment = env;
        pmrem.dispose();
      }
    } catch (e) { console.warn('env skip', e); }

    hall = window.HallScene.build(scene);
    dimG = buildDimensions();

    // 压一压环境反射强度，避免浅色环境把墙面刷白
    scene.traverse(function (o) {
      if (o.isMesh && o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) {
          if (m.isMeshStandardMaterial && m.envMapIntensity !== undefined) m.envMapIntensity = 0.35;
        });
      }
    });

    // 故事条刻度
    const track = document.getElementById('storyTrack');
    S.stations.forEach(function (st) {
      const s = document.createElement('span');
      s.textContent = st.no;
      track.appendChild(s);
    });

    bindUI();
    updatePanel();

    clock = new THREE.Clock();
    animate();

    // 首帧渲染完成后淡出
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        document.getElementById('loading').classList.add('off');
        window.__SHOWROOM_READY__ = true;
      });
    });

    // 对外接口（截图/调试用）
    window.__hallRoot = hall.root;
    window.__showroom = {
      setView: setView, goStation: goStation,
      camera: function () { return camera; },
      renderer: function () { return renderer; },
      scene: function () { return scene; },
      hall: function () { return hall; }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
