/* ===========================================================
   app.js — 相机、视图、尺寸标注、人视漫游、交互
   =========================================================== */
(function () {
  const S = window.SHOWROOM;
  const W = S.W, D = S.D;
  const OX = -W / 2, OZ = -D / 2;

  let renderer, scene, perspCam, orthoCam, activeCam, controls;
  let hall, raf = null, clock;
  let view = 'persp';
  let labelEls = [];
  let dimOn = true, labelOn = true;

  const $ = function (id) { return document.getElementById(id); };
  const stageW = function () { return window.innerWidth; };
  const stageH = function () { return window.innerHeight; };

  function wpos(x, y, z) { return new THREE.Vector3(x + OX, y, z + OZ); }

  /* ---------------- 初始化 ---------------- */
  function init() {
    THREE.ColorManagement.legacyMode = false;
    const canvas = $('scene');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(stageW(), stageH());
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06110D);
    scene.fog = new THREE.Fog(0x06110D, 55, 110);

    // 基座
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(W + 3.4, 0.5, D + 5.4),
      new THREE.MeshStandardMaterial({ color: 0x0A1712, roughness: 0.95, metalness: 0.05 })
    );
    base.position.set(0, -0.26, 0.9);
    base.receiveShadow = true;
    scene.add(base);

    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(W + 3.9, 0.03, D + 5.9),
      new THREE.MeshStandardMaterial({ color: 0x14251C, roughness: 0.9 })
    );
    rim.position.set(0, -0.055, 0.9);
    scene.add(rim);

    const rimLine = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(W + 3.9, 0.03, D + 5.9)),
      new THREE.LineBasicMaterial({ color: 0x2E9A5F })
    );
    rimLine.position.set(0, -0.055, 0.9);
    scene.add(rimLine);

    // 环境光照（IBL）：让金属、玻璃、亚克力产生真实反射
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromScene(new THREE.RoomEnvironment(), 0.035);
    scene.environment = envRT.texture;

    hall = window.HallScene.build(scene);

    const aspect = stageW() / stageH();
    perspCam = new THREE.PerspectiveCamera(48, aspect, 0.1, 220);
    perspCam.position.set(6.0, 15.0, 26.5);

    orthoCam = new THREE.OrthographicCamera(-18, 18, 10, -10, 0.1, 120);

    activeCam = perspCam;

    controls = new THREE.OrbitControls(perspCam, renderer.domElement);
    controls.target.set(1.6, 0.9, 0.5);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = 4;
    controls.maxDistance = 78;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minPolarAngle = 0.05;
    controls.update();

    clock = new THREE.Clock();

    setView('persp', true);
    window.__hall = { scene: scene, renderer: renderer, hall: hall, cam: perspCam };
    buildLabels();
    bindUI();
    Layout2D.init($('layout2d'), S);
    updateHotspots();

    // 开场
    setTimeout(function () {
      $('loading').classList.add('done');
      setTimeout(function () { $('hint').classList.add('fade'); }, 6500);
    }, 320);

    // 首次进入自动轻微环绕
    introFly();
    animate();
  }

  let intro = { active: true, t: 0 };
  function introFly() {
    intro.active = true;
    intro.t = 0;
  }

  /* ---------------- 尺寸 / 热点标签 ---------------- */
  function buildLabels() {
    const layer = $('labels');
    layer.innerHTML = '';
    labelEls = [];

    function mk(cls, html, pos, tag, scope) {
      const d = document.createElement('div');
      d.className = 'dim-label ' + cls;
      d.innerHTML = html;
      layer.appendChild(d);
      const el = { el: d, pos: wpos(pos[0], pos[1], pos[2]), tag: tag, cls: cls, scope: scope || 'all' };
      labelEls.push(el);
      return el;
    }

    // 总尺寸（三维 / 俯视 / 主视）
    mk('total', '28 550', [W / 2, 0.06, D + 1.55], 'dim', 'all');
    mk('total', '16 500', [-1.35, 0.06, D / 2], 'dim', 'all');
    // 分区尺寸（俯视）
    mk('', '8 200 × 6 600', [6.55, 0.06, 15.05], 'dim', 'top');
    mk('', '9 750 × 5 300', [23.3, 0.06, 6.05], 'dim', 'top');
    mk('', '7 050 × 5 200', [24.6, 0.06, 11.55], 'dim', 'top');
    mk('', '中央通道 4 300', [13.6, 0.06, 7.4], 'dim', 'top');
    mk('', '结构柱 800 × 800', [9.25, 0.06, 4.98], 'dim', 'top');
    // 层高（主视图）
    mk('', '层高 3 600 ｜ 吊顶 3 050', [6.4, 3.45, 2.6], 'dim', 'front');

    // 分区名（俯视）
    S.zones.forEach(function (z) {
      const area = Math.round((z.x2 - z.x1) * (z.z2 - z.z1));
      mk('zone', '<em>' + z.no + '</em>' + z.name.replace(/\s·\s.*/, '') + '<s>' + area + '㎡</s>',
        [(z.x1 + z.x2) / 2, 0.06, (z.z1 + z.z2) / 2], 'zone', 'top');
    });

    // 热点（三维）
    hall.hotspots.forEach(function (h) {
      mk('hot', '<b>' + h.text + '</b><i>' + h.sub + '</i>', h.pos, 'hot', 'persp');
    });
  }

  const tmpV = new THREE.Vector3();
  function updateLabels() {
    const w = stageW(), h = stageH();
    for (let i = 0; i < labelEls.length; i++) {
      const L = labelEls[i];
      const show = shouldShow(L);
      if (!show) { if (L.el.style.display !== 'none') L.el.style.display = 'none'; continue; }
      tmpV.copy(L.pos).project(activeCam);
      const x = (tmpV.x * 0.5 + 0.5) * w;
      const y = (-tmpV.y * 0.5 + 0.5) * h;
      if (tmpV.z > 1 || x < -120 || x > w + 120 || y < -60 || y > h + 60) {
        L.el.style.display = 'none';
        continue;
      }
      L.el.style.display = 'block';
      L.el.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
    }
  }

  function shouldShow(L) {
    if (view === 'tour') return false;
    if (L.tag === 'hot') return labelOn && view === 'persp';
    if (L.tag === 'zone') return view === 'top';
    if (L.tag === 'dim') {
      if (!dimOn) return false;
      if (L.scope === 'all') return true;
      return view === L.scope;
    }
    return false;
  }

  function updateHotspots() { }

  /* ---------------- 视图切换 ---------------- */
  function setView(v, silent) {
    if (view === v && !silent) return;
    view = v;

    document.querySelectorAll('.view-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.view === v);
    });

    const isTour = v === 'tour';
    $('labels').classList.toggle('hide', isTour);

    if (v === 'top') {
      activeCam = orthoCam;
      controls.enabled = false;
      hall.ceilPanel.visible = false;
      hall.near.visible = true;
      hall.furn.visible = true;
      hall.columns.visible = true;
      fitOrthoTop();
      orthoCam.position.set(2.3, 42, 0);
      orthoCam.up.set(0, 0, -1);
      orthoCam.lookAt(2.3, 0, 0);
    } else if (v === 'front') {
      activeCam = orthoCam;
      controls.enabled = false;
      hall.ceilPanel.visible = false;
      hall.near.visible = true;
      hall.furn.visible = false;
      hall.columns.visible = false;
      fitOrthoFront();
      orthoCam.position.set(1.9, 2.3, -2.4);
      orthoCam.up.set(0, 1, 0);
      orthoCam.lookAt(1.9, 2.3, -30);
    } else {
      activeCam = perspCam;
      controls.enabled = !isTour;
      hall.near.visible = isTour;
      hall.ceil.visible = isTour;
      hall.ceilPanel.visible = isTour;
      hall.columns.visible = true;
      hall.furn.visible = $('swFurn').checked;
      if (v === 'persp') {
        perspCam.position.set(6.0, 15.0, 26.5);
        controls.target.set(1.6, 0.9, 0.5);
        controls.update();
        if (!silent) stopTour(false);
      }
    }

    if (v !== 'tour') stopTour(true);
  }

  function fitOrthoTop() {
    const aspect = stageW() / stageH();
    let fw = Math.max(W + 11.5, (D + 7.0) * aspect);
    const hw = fw / 2, hh = hw / aspect;
    orthoCam.left = -hw; orthoCam.right = hw; orthoCam.top = hh; orthoCam.bottom = -hh;
    orthoCam.updateProjectionMatrix();
  }
  function fitOrthoFront() {
    const aspect = stageW() / stageH();
    let fw = Math.max(16.4, 7.2 * aspect);
    const hw = fw / 2, hh = hw / aspect;
    orthoCam.left = -hw; orthoCam.right = hw; orthoCam.top = hh; orthoCam.bottom = -hh;
    orthoCam.updateProjectionMatrix();
  }

  /* ---------------- 漫游 ---------------- */
  const tour = { active: false, playing: false, idx: 0, phase: 'hold', t: 0, speed: 1 };
  const lookTarget = new THREE.Vector3();

  function stationCam(st) {
    return wpos(st.cam[0], st.h, st.cam[1]);
  }
  function stationLook(st) {
    return wpos(st.look[0], st.h - 0.06, st.look[1]);
  }

  function startTour() {
    if (view !== 'tour') setView('tour', true);
    tour.active = true;
    tour.playing = true;
    tour.phase = 'hold';
    tour.t = 0;
    tour.idx = Math.min(tour.idx, S.stations.length - 1);
    placeAtStation(tour.idx);
    syncPlayUI();
    showStation(tour.idx);
  }

  function stopTour(quiet) {
    tour.active = false;
    tour.playing = false;
    syncPlayUI();
  }

  function togglePlay() {
    if (!tour.active) { tour.idx = 0; startTour(); return; }
    tour.playing = !tour.playing;
    if (view !== 'tour') setView('tour', true);
    syncPlayUI();
  }

  function placeAtStation(i) {
    const st = S.stations[i];
    perspCam.position.copy(stationCam(st));
    activeCam = perspCam;
    lookTarget.copy(stationLook(st));
    perspCam.lookAt(lookTarget);
  }

  function syncPlayUI() {
    const btn = $('btnPlay');
    btn.classList.toggle('on', tour.active && tour.playing);
    $('playIco').textContent = (tour.active && tour.playing) ? '❙❙' : '▶';
  }

  function gotoStation(i, autoPlay) {
    i = Math.max(0, Math.min(S.stations.length - 1, i));
    tour.idx = i;
    tour.phase = 'hold';
    tour.t = 0;
    tour.active = true;
    if (view !== 'tour') setView('tour', true);
    placeAtStation(i);
    showStation(i);
    if (autoPlay) { tour.playing = true; }
    syncPlayUI();
    updateProgress();
  }

  let currentStation = 0;
  function showStation(i) {
    if (i === currentStation && $('stTitle').textContent) return;
    currentStation = i;
    const st = S.stations[i];
    $('stNo').textContent = st.no;
    $('stZone').textContent = st.zone;
    $('stTitle').textContent = st.title;
    $('stText').innerHTML = st.text;
    $('stCount').textContent = st.no + ' / ' + String(S.stations.length).padStart(2, '0');
    $('stMetrics').innerHTML = st.metrics.map(function (m) {
      return '<div class="metric"><u>' + m[0] + '</u><em>' + m[1] + '</em></div>';
    }).join('');
    document.querySelectorAll('.stop').forEach(function (b, k) {
      b.classList.toggle('active', k === i);
    });
    // 右侧面板微动画
    const p = $('rightPanel');
    p.style.animation = 'none';
    void p.offsetWidth;
    p.style.animation = 'fadeIn .35s ease';
  }

  function updateProgress() {
    const total = S.stations.length;
    let p = 0;
    if (tour.phase === 'move' && tour.idx > 0) {
      // 段进度由 updateTour 更新
      p = (tour.idx - 1 + tour.segProgress) / (total - 1);
    } else {
      p = tour.idx / (total - 1);
    }
    $('progressBar').style.width = (Math.max(0, Math.min(1, p)) * 100).toFixed(2) + '%';
  }

  function updateTour(dt) {
    if (!tour.active) return;
    const total = S.stations.length;

    if (tour.phase === 'hold') {
      if (tour.playing) tour.t += dt * tour.speed;
      const st = S.stations[tour.idx];
      // 呼吸感
      const bob = Math.sin(performance.now() * 0.0011) * 0.008;
      perspCam.position.copy(stationCam(st));
      perspCam.position.y += bob;
      lookTarget.copy(stationLook(st));
      perspCam.lookAt(lookTarget);
      if (tour.playing && tour.t > 2.9) {
        if (tour.idx >= total - 1) {
          tour.idx = 0;
          tour.phase = 'hold';
          tour.t = 0;
          placeAtStation(0);
          showStation(0);
        } else {
          tour.phase = 'move';
          tour.t = 0;
          tour.segProgress = 0;
        }
      }
    } else {
      const a = S.stations[tour.idx - 1];
      const b = S.stations[tour.idx];
      const pa = stationCam(a), pb = stationCam(b);
      const dist = pa.distanceTo(pb);
      const dur = Math.max(2.1, dist / 1.35);
      if (tour.playing) tour.t += dt * tour.speed;
      const k = Math.min(1, tour.t / dur);
      tour.segProgress = k;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      perspCam.position.lerpVectors(pa, pb, e);
      const la = stationLook(a), lb = stationLook(b);
      lookTarget.lerpVectors(la, lb, e);
      perspCam.lookAt(lookTarget);
      if (k >= 1) {
        tour.phase = 'hold';
        tour.t = 0;
        showStation(tour.idx);
      }
    }
    updateProgress();
  }

  /* ---------------- UI ---------------- */
  function bindUI() {
    document.querySelectorAll('.view-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        const v = b.dataset.view;
        if (v === 'tour') { tour.idx = 0; startTour(); }
        else setView(v);
      });
    });

    $('swDim').addEventListener('change', function (e) { dimOn = e.target.checked; });
    $('swLabel').addEventListener('change', function (e) { labelOn = e.target.checked; });
    $('swCeil').addEventListener('change', function (e) {
      if (view === 'tour') { hall.ceil.visible = e.target.checked; hall.ceilPanel.visible = e.target.checked; }
    });
    $('swFurn').addEventListener('change', function (e) { hall.furn.visible = e.target.checked; });
    $('swRoute').addEventListener('change', function (e) { hall.route.visible = e.target.checked; });

    $('btnPlay').addEventListener('click', togglePlay);
    $('btnPrev').addEventListener('click', function () {
      gotoStation(tour.active ? tour.idx - 1 : 0, true);
    });
    $('btnNext').addEventListener('click', function () {
      gotoStation(tour.active ? tour.idx + 1 : 0, true);
    });

    // 站点条
    const track = $('storyTrack');
    S.stations.forEach(function (st, i) {
      const d = document.createElement('div');
      d.className = 'stop';
      d.innerHTML = '<span>' + st.zone.split(' ')[0] + '</span>';
      d.title = st.title;
      d.addEventListener('click', function () { gotoStation(i, true); });
      track.appendChild(d);
    });

    document.querySelectorAll('.speed button').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('.speed button').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        tour.speed = parseFloat(b.dataset.speed);
      });
    });

    $('btnLayout2D').addEventListener('click', function () {
      Layout2D.show(true);
      $('labels').classList.add('hide');
      this.classList.add('active');
    });
    $('btnExport').addEventListener('click', function () { Layout2D.exportPNG(); });

    // 2D 图关闭
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Escape') { Layout2D.show(false); $('labels').classList.toggle('hide', view === 'tour'); }
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      if (e.code === 'ArrowRight') gotoStation(tour.active ? tour.idx + 1 : 0, true);
      if (e.code === 'ArrowLeft') gotoStation(tour.active ? tour.idx - 1 : 0, true);
    });

    window.addEventListener('resize', onResize);

    // 用户拖拽时退出漫游
    renderer.domElement.addEventListener('pointerdown', function () {
      if (tour.active && tour.playing) {
        tour.playing = false;
        syncPlayUI();
      }
      intro.active = false;
    });
  }

  function onResize() {
    const w = stageW(), h = stageH();
    renderer.setSize(w, h);
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
    if (view === 'top') fitOrthoTop();
    else if (view === 'front') fitOrthoFront();
    Layout2D.resize();
  }

  /* ---------------- 主循环 ---------------- */
  let last = 0, elapsed = 0;
  function animate() {
    raf = requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;

    if (intro.active) {
      intro.t += dt;
      const k = Math.min(1, intro.t / 2.6);
      const e = 1 - Math.pow(1 - k, 3);
      perspCam.position.set(
        6.0 + Math.sin(e * Math.PI * 0.5) * 2.8 * (1 - e),
        15.0 + (1 - e) * 8,
        26.5 - (1 - e) * 2.5
      );
      controls.target.set(1.6, 0.9, 0.5);
      controls.update();
      if (k >= 1) { intro.active = false; }
    }

    if (view === 'tour') {
      updateTour(dt);
    } else if (view === 'persp') {
      controls.update();
    } else if (view === 'top') {
      // 缓慢环绕以体现立体（仅轻微）
    }

    hall.update(elapsed, dt);
    renderer.render(scene, activeCam);
    updateLabels();
  }

  /* ---------------- 启动 ---------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // 供外部调用
  window.HallApp = {
    setView: setView,
    gotoStation: gotoStation,
    startTour: startTour
  };
})();
