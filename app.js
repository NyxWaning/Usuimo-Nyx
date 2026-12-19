
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function pad(n) { return String(n).padStart(2, '0'); }
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------------- 场景定义 ---------------- */
  var SCENES = [
    { id: 'sc-open',     name: '开场',   dur: 3600 },
    { id: 'sc-hero',     name: '主视觉', dur: 4600 },
    { id: 'sc-panel',    name: '面板',   dur: 16500 },
    { id: 'sc-features', name: '亮点',   dur: 7600 },
    { id: 'sc-notice',   name: '注意',   dur: 9500 },
    { id: 'sc-outro',    name: '加入',   dur: 7400 }
  ];

  var TAB_DATA = [
    { page: 'battle', name: '战斗', tags: ['无敌', '秒杀', '不遇敌', '穿墙', '通透'],
      desc: '免伤免控，清场照常掉落，一键点亮全图。' },
    { page: 'res', name: '数值', tags: ['金钱修改', '全员回满', '全道具', '专属装备'],
      desc: '队伍状态一键补满，六件兑换码装备直接发放。' },
    { page: 'char', name: '状态', tags: ['升级', '满级', '经验', '兴奋值', '过贤者'],
      desc: '等级经验随意拉满，主角状态实时读写。' },
    { page: 'move', name: '移动', tags: ['三档移速', '坐标书签', '地图传送'],
      desc: '走路带风，中文地图名直达任意角落。' },
    { page: 'kk', name: '妹妹', tags: ['好感度', '心数', '厨艺'],
      desc: '读取、修改、拉满，剧情节奏自己掌握。' },
    { page: 'daily', name: '日常', tags: ['睡觉', '休息', '烹饪大师'],
      desc: '跳过夜晚与整日，下厨自动备料，节奏全由你定。' },
    { page: 'sp', name: '特别', tags: ['单抽', '十连', '透视', '满成就', '全图鉴', '全CG'],
      desc: '扭蛋提前看稀有度，成就图鉴 CG 一键补全。' },
    { page: 'adv', name: '高级', tags: ['掉落权重', '呼吸摇晃', '特效精简', '变量开关'],
      desc: '掉落池自在编辑，镜头与特效随你调节。' },
    { page: 'log', name: '日志', tags: ['实时日志', '一键导出', '检查更新'],
      desc: '关键事件全程留痕，官方热更新照常可用。' }
  ];

  var panelScene = $('sc-panel');
  var pvPanel = $('pv-panel');
  var ball = $('pv-ball');
  var stageEl = $('panel-stage');
  var rigEl = $('panel-rig');
  var tagsEl = $('pc-tags');
  var progEl = $('pc-prog');
  var pcIdx = $('pc-idx');
  var pcName = $('pc-name');
  var pcDesc = $('pc-desc');
  var toastEl = $('toast');
  var copySheet = $('copy-sheet');

  /* ---------------- 章节条与演示元素缓存 ---------------- */
  var chaptersEl = $('chapters');
  var chapEls = [], chapBars = [];
  SCENES.forEach(function (s, i) {
    var d = document.createElement('div');
    d.className = 'chap';
    d.innerHTML = '<span class="chap-name">' + pad(i + 1) + ' · ' + s.name + '</span>' +
                  '<div class="chap-bar"><i></i></div>';
    d.addEventListener('click', function () { goTo(i); });
    chaptersEl.appendChild(d);
    chapEls.push(d);
    chapBars.push(d.querySelector('.chap-bar i'));
  });

  for (var p = 0; p < TAB_DATA.length; p++) {
    var seg = document.createElement('span');
    seg.className = 'pc-chip';
    seg.innerHTML = '<i></i>';
    progEl.appendChild(seg);
  }
  var progSegs = progEl.querySelectorAll('.pc-chip');

  var tabs = pvPanel.querySelectorAll('.pv-tab');
  var pages = pvPanel.querySelectorAll('.pv-page');
  var animEls = pvPanel.querySelectorAll('.pv-anim');
  pages.forEach(function (pg) {
    var btns = pg.querySelectorAll('.pv-btn');
    for (var i = 0; i < btns.length; i++) btns[i].style.setProperty('--i', i);
  });

  /* ---------------- 星尘画布（离屏光点精灵，低开销） ---------------- */
  var canvas = $('dust');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, parts = [];
  var COLORS = ['120,180,255', '160,120,255', '90,220,180'];
  var sprites = COLORS.map(function (c) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    var g = cv.getContext('2d');
    var grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(' + c + ',1)');
    grd.addColorStop(0.4, 'rgba(' + c + ',0.55)');
    grd.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
    return cv;
  });

  function resizeDust() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var max = reduce ? 14 : 46, min = reduce ? 10 : 24;
    var n = Math.round(Math.min(max, Math.max(min, (W * H) / 23000)));
    parts = [];
    for (var i = 0; i < n; i++) {
      parts.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.4 + 0.8,
        vx: (Math.random() - 0.5) * 0.03,
        vy: -(Math.random() * 0.022 + 0.008),
        a: Math.random() * 0.36 + 0.16,
        s: i % 3,
        tw: Math.random() * 6.283,
        ts: Math.random() * 0.0009 + 0.0004
      });
    }
  }

  function drawDust(dt) {
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.tw += p.ts * dt;
      if (p.y < -8) { p.y = H + 8; p.x = Math.random() * W; }
      if (p.x < -8) p.x = W + 8;
      else if (p.x > W + 8) p.x = -8;
      var size = p.r * 7;
      ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(p.tw));
      ctx.drawImage(sprites[p.s], p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- 时钟 ---------------- */
  var clockEl = $('pv-clock');
  function tickClock() {
    var d = new Date();
    clockEl.textContent = d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  tickClock();
  setInterval(tickClock, 1000);

  /* ---------------- 面板演示状态 ---------------- */
  var state = { cur: 0, elapsed: 0 };
  var panelState = { ballShown: false, ballTapped: false, opened: false, openDone: false, activeTab: -1, nextTabAt: 0 };
  var OPEN_AT = 980, OPEN_MS = 340, TAB_STEP = 1500;

  function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }
  function easeScale(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function showTab(i) {
    panelState.activeTab = i;
    var d = TAB_DATA[i];
    for (var k = 0; k < tabs.length; k++) tabs[k].classList.toggle('on', k === i);
    for (var j = 0; j < pages.length; j++) pages[j].classList.toggle('on', j === i);
    pcIdx.textContent = pad(i + 1);
    pcName.textContent = d.name;
    pcDesc.textContent = d.desc;
    var html = '';
    for (var t = 0; t < d.tags.length; t++) {
      html += '<span class="pc-tag" style="--td:' + (t * 0.055).toFixed(3) + 's">' + d.tags[t] + '</span>';
    }
    tagsEl.innerHTML = html;
    for (var s = 0; s < progSegs.length; s++) {
      progSegs[s].classList.toggle('done', s < i);
      progSegs[s].classList.toggle('cur', s === i);
    }
  }

  function applyOpen(p) {
    if (p >= 1) {
      pvPanel.style.opacity = '1';
      pvPanel.style.transform = 'none';
      for (var i = 0; i < animEls.length; i++) animEls[i].style.opacity = '1';
      return;
    }
    var e = easeOutQuart(p), es = easeScale(p);
    pvPanel.style.opacity = e.toFixed(3);
    pvPanel.style.transform = 'scale(' + (0.06 + 0.94 * es).toFixed(4) + ')';
    var o = es.toFixed(3);
    for (var j = 0; j < animEls.length; j++) animEls[j].style.opacity = o;
  }

  function resetPanel() {
    panelState.ballShown = false;
    panelState.ballTapped = false;
    panelState.opened = false;
    panelState.openDone = false;
    panelState.activeTab = -1;
    panelState.nextTabAt = 0;
    pvPanel.style.opacity = '0';
    pvPanel.style.transform = 'scale(.06)';
    for (var i = 0; i < animEls.length; i++) animEls[i].style.opacity = '0';
    ball.classList.remove('show', 'tap');
    for (var k = 0; k < tabs.length; k++) tabs[k].classList.toggle('on', k === 0);
    for (var j = 0; j < pages.length; j++) pages[j].classList.toggle('on', j === 0);
    pcIdx.textContent = '01';
    pcName.textContent = TAB_DATA[0].name;
    pcDesc.textContent = TAB_DATA[0].desc;
    tagsEl.innerHTML = TAB_DATA[0].tags.map(function (tag, idx) {
      return '<span class="pc-tag" style="--td:' + (idx * 0.055).toFixed(3) + 's">' + tag + '</span>';
    }).join('');
    for (var s = 0; s < progSegs.length; s++) {
      progSegs[s].classList.toggle('done', false);
      progSegs[s].classList.toggle('cur', s === 0);
    }
    rig.tpx = 0; rig.tpy = 0; rig.px = 0; rig.py = 0;
  }

  /* ---------------- 3D 视角控制 ---------------- */
  var rig = { scale: 1, px: 0, py: 0, tpx: 0, tpy: 0 };

  function fitRig() {
    var sw = stageEl.clientWidth, sh = stageEl.clientHeight;
    if (!sw || !sh) return;
    rig.scale = Math.max(0.3, Math.min(1, (sw - 48) / 360, (sh - 40) / 560));
  }

  /* 场景内容超出屏幕时加 .flow（顶对齐），保证顶部完整、可滚动 */
  function checkSceneFlow() {
    var els = document.querySelectorAll('.scene');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      el.classList.toggle('flow', el.scrollHeight > el.clientHeight + 1);
    }
  }

  function updateRig(now, dt) {
    if (SCENES[state.cur].id !== 'sc-panel') return;
    var k = Math.min(1, dt / 1000 * 9);
    rig.px += (rig.tpx - rig.px) * k;
    rig.py += (rig.tpy - rig.py) * k;
    var t = now / 1000;
    var intro = Math.min(1, state.elapsed / 900);
    var e = easeOutCubic(intro);
    var sway = reduce ? 0 : 1;
    var narrow = window.innerWidth < 760 ? 0.8 : 1;
    var ry = Math.sin(t * 0.66) * 19 * narrow * sway + rig.px * 18 - (1 - e) * 46;
    var rx = 6 + Math.sin(t * 0.5) * 6.5 * narrow * sway - rig.py * 11 + (1 - e) * 15;
    var ty = Math.sin(t * 0.9) * 5 * narrow * sway;
    var sc = rig.scale * (0.86 + 0.14 * e);
    rigEl.style.transform = 'translate3d(0,' + ty.toFixed(2) + 'px,0) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')';
  }

  function onStageMove(e) {
    if (SCENES[state.cur].id !== 'sc-panel') return;
    var r = stageEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    rig.tpx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
    rig.tpy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
  }
  stageEl.addEventListener('pointermove', onStageMove);
  stageEl.addEventListener('pointerdown', onStageMove);
  stageEl.addEventListener('pointerleave', function () { rig.tpx = 0; rig.tpy = 0; });
  stageEl.addEventListener('pointercancel', function () { rig.tpx = 0; rig.tpy = 0; });
  stageEl.addEventListener('pointerup', function () {
    if (rig.tpx || rig.tpy) { rig.tpx *= 0.35; rig.tpy *= 0.35; }
  });

  /* ---------------- 场景 4：亮点页卡片视差 ---------------- */
  var featScene = $('sc-features');
  var featCards = featScene ? featScene.querySelectorAll('.feat-card') : [];
  var featA = { tx: 0, ty: 0, x: 0, y: 0, on: false };
  function featTiltReset() {
    featA.on = false; featA.tx = 0; featA.ty = 0; featA.x = 0; featA.y = 0;
    for (var i = 0; i < featCards.length; i++) {
      featCards[i].style.translate = '';
      featCards[i].style.rotate = '';
    }
  }
  function featTilt(dt) {
    if (SCENES[state.cur].id !== 'sc-features' || reduce) {
      if (featA.on || featA.x || featA.y) featTiltReset();
      return;
    }
    featA.on = true;
    var k = Math.min(1, dt / 1000 * 7);
    featA.x += (featA.tx - featA.x) * k;
    featA.y += (featA.ty - featA.y) * k;
    var hw = window.innerWidth / 2, hh = window.innerHeight / 2;
    for (var j = 0; j < featCards.length; j++) {
      var c = featCards[j], r = c.getBoundingClientRect();
      var dx = ((r.left + r.width / 2) - window.innerWidth / 2) / hw;
      var dy = ((r.top + r.height / 2) - window.innerHeight / 2) / hh;
      c.style.translate = (featA.x * 9 + dx * 4).toFixed(2) + 'px ' + (featA.y * 9 + dy * 4).toFixed(2) + 'px';
      c.style.rotate = (featA.y * 2.4 - featA.x * 1.6).toFixed(2) + 'deg';
    }
  }
  if (featScene) {
    featScene.addEventListener('pointermove', function (e) {
      var r = featScene.getBoundingClientRect();
      if (!r.width || !r.height) return;
      featA.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      featA.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
    });
    featScene.addEventListener('pointerleave', function () { featA.tx = 0; featA.ty = 0; });
    featScene.addEventListener('pointercancel', function () { featA.tx = 0; featA.ty = 0; });
  }

  /* ---------------- 面板场景逐帧更新 ---------------- */
  function updatePanel(now, dt) {
    var el = state.elapsed;
    if (!panelState.ballShown && el > 100) {
      ball.classList.add('show');
      panelState.ballShown = true;
    }
    if (!panelState.ballTapped && el > 780) {
      ball.classList.add('tap');
      panelState.ballTapped = true;
    }
    if (!panelState.opened && el > OPEN_AT) {
      panelState.opened = true;
      showTab(0);
      panelState.nextTabAt = el + TAB_STEP;
    }
    if (panelState.opened) {
      if (!panelState.openDone) {
        var op = Math.min(1, (el - OPEN_AT) / OPEN_MS);
        applyOpen(op);
        if (op >= 1) panelState.openDone = true;
      }
      if (panelState.activeTab < TAB_DATA.length - 1 && el >= panelState.nextTabAt) {
        showTab(panelState.activeTab + 1);
        panelState.nextTabAt += TAB_STEP;
      }
    }
    updateRig(now, dt);
  }

  /* ---------------- 注意场景：顿感轮播 ---------------- */
  // 每次旋转 120° 后停顿，rotateY 走负向让卡牌一张张转到面前
  var noticeEl = $('sc-notice');
  var noticeCards = noticeEl ? noticeEl.querySelector('.notice-cards') : null;
  var notice = { angle: 0, idx: 0, wait: 0, done: false, cycle: 0 };
  var N_TURN_MS = 900, N_HOLD_MS = 1800;
  function updateNotice(dt) {
    if (!noticeCards || reduce) return;
    if (SCENES[state.cur].id !== 'sc-notice') return;
    if (notice.wait > 0) {
      notice.wait -= dt;
      return;
    }
    var target = -(notice.idx + 1) * 120;
    var step = dt / N_TURN_MS;
    var eased = 1 - Math.pow(1 - step, 3);
    notice.angle += (target - notice.angle) * eased;
    if (Math.abs(target - notice.angle) < 0.4) {
      notice.angle = target;
      // 从第三张（idx=2，angle=-360）转回第一张时转完一整圈，停顿后再停轮播等待切幕
      if (notice.idx === 2) {
        notice.idx = 0;
        notice.wait = N_HOLD_MS;
        notice.done = true;
      } else {
        notice.idx = (notice.idx + 1) % 3;
        notice.wait = N_HOLD_MS;
      }
    }
    noticeCards.style.transform = 'rotateY(' + notice.angle.toFixed(2) + 'deg) translateY(-34px)';
  }

  /* ---------------- 时间线 ---------------- */
  function goTo(i) {
    state.cur = ((i % SCENES.length) + SCENES.length) % SCENES.length;
    state.elapsed = 0;
    SCENES.forEach(function (s, k) {
      $(s.id).classList.toggle('active', k === state.cur);
    });
    for (var k = 0; k < chapEls.length; k++) {
      chapEls[k].classList.toggle('cur', k === state.cur);
      chapEls[k].classList.toggle('done', k < state.cur);
      chapBars[k].style.transform = 'scaleX(' + (k < state.cur ? 1 : 0) + ')';
    }
    if (SCENES[state.cur].id === 'sc-panel') {
      fitRig();
      resetPanel();
    }
    if (SCENES[state.cur].id === 'sc-notice') {
      notice.angle = 0; notice.idx = 0; notice.wait = 0; notice.done = false;
      if (noticeCards) noticeCards.style.transform = 'rotateY(0deg) translateY(-34px)';
    }
    checkSceneFlow();
  }

  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(48, now - last);
    last = now;
    if (document.hidden) return;
    var s = SCENES[state.cur];
    state.elapsed += dt;
    var p = Math.min(1, state.elapsed / s.dur);
    chapBars[state.cur].style.transform = 'scaleX(' + p.toFixed(4) + ')';
    // 注意场景：等轮播转回第一张并停顿后才切幕（不按 dur 硬切）
    var shouldAdvance = state.elapsed >= s.dur;
    if (s.id === 'sc-notice') shouldAdvance = (reduce ? state.elapsed >= s.dur : (!!notice.done && notice.wait <= 0 && state.elapsed >= 1000));
    if (shouldAdvance) {
      if (state.cur === SCENES.length - 1) {
        if (state.elapsed >= s.dur + 4000) {
          goTo(0);
          drawDust(dt);
          return;
        }
        drawDust(dt);
        return;
      }
      notice.done = false;
      goTo(state.cur + 1);
      drawDust(dt);
      return;
    }
    if (s.id === 'sc-panel') updatePanel(now, dt);
    else if (s.id === 'sc-features') featTilt(dt);
    else if (s.id === 'sc-notice') updateNotice(dt);
    else if (s.id === 'sc-open') {
      /* 开场不需要逐帧逻辑，仅保持星尘流动 */
    }
    drawDust(dt);
  }

  /* ---------------- 复制群号（多级兜底） ---------------- */
  var toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1600);
  }
  function copyDone() {
    var btn = $('copy-qq');
    btn.textContent = '已复制';
    setTimeout(function () { btn.textContent = '复制群号'; }, 1400);
    toast('群号已复制');
  }
  function copyFallback() {
    var ta = document.createElement('textarea');
    ta.value = '454493903';
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (ok) copyDone();
    else copySheet.classList.add('show');
  }
  $('copy-qq').addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText('454493903').then(copyDone, copyFallback);
    } else copyFallback();
  });
  $('copy-sheet-close').addEventListener('click', function () { copySheet.classList.remove('show'); });
  copySheet.addEventListener('click', function (e) { if (e.target === copySheet) copySheet.classList.remove('show'); });

  /* ---------------- 交互与尺寸 ---------------- */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') goTo(state.cur + 1);
    else if (e.key === 'ArrowLeft') goTo(state.cur - 1);
  });

  var resizeRaf = 0;
  function scheduleResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      resizeDust();
      if (SCENES[state.cur].id === 'sc-panel') fitRig();
      checkSceneFlow();
    });
  }
  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', function () {
    setTimeout(scheduleResize, 260);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize);
  }

  document.addEventListener('visibilitychange', function () {
    last = performance.now();
    if (!document.hidden) scheduleResize();
  });

  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      last = performance.now();
      scheduleResize();
    }
  });

  resizeDust();
  goTo(0);
  requestAnimationFrame(frame);
})();
