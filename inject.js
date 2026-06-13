(function () {
  'use strict';

  var DOM = window.top;
  try { DOM = window.top.document ? window.top : window; } catch (e) {}

  var IS_TOP = (window === DOM);
  var DEBUG = true;
  function log() { if (DEBUG) console.log('[SCAU]' + (IS_TOP ? '' : '[f]'), Array.prototype.slice.call(arguments).join(' ')); }

  if (!DOM.__scau) DOM.__scau = { teacherNames: [], snipeState: {}, snipeInterval: 1000, snipeRunning: false, snipeLoop: null, panel: null, xhrCount: 0, cartOpen: false, disclaimer: '该功能请谨慎使用，不保证一定能抢到课，请多开一个网页手动抢课作为保底措施。' };
  var S = DOM.__scau;

  var processedEls = new WeakSet();
  var obs = null, scanTimer = null;

  var TEACHER_RE = /(教授|副教授|讲师|助教|研究员|副研究员|高级工程师|高级实验师|实验师|工程师)/;
  function esc(s) { return s ? String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : ''; }

  // ---- 教师评价 ----
  function parseJsxx(jsxx) {
    if (!jsxx || jsxx === '--') return;
    var a = jsxx.split(';');
    for (var i = 0; i < a.length; i++) {
      var p = a[i].split('/');
      if (p.length >= 2) { var n = p[1].trim(); if (n && S.teacherNames.indexOf(n) === -1) S.teacherNames.push(n); }
    }
  }
  function findTeachers(obj) {
    if (!obj) return;
    if (Array.isArray(obj)) { for (var i = 0; i < obj.length; i++) findTeachers(obj[i]); return; }
    if (typeof obj !== 'object') return;
    if (typeof obj.jsxx === 'string') parseJsxx(obj.jsxx);
    var keys = Object.keys(obj);
    for (var j = 0; j < keys.length; j++) { var v = obj[keys[j]]; if (v && typeof v === 'object') findTeachers(v); }
  }
  function extractName(t) {
    var m = t.match(TEACHER_RE); if (!m) return null;
    var title = m[1], idx = m.index;
    var s = t.substring(Math.max(0, idx - 5), idx + title.length);
    var nm = s.match(/[\u4e00-\u9fa5]{2,4}(?=\s*\/?\s*教授|副教授|讲师|助教|研究员|副研究员|高级工程师|高级实验师|实验师|工程师)/);
    if (nm) return nm[0];
    var b = t.substring(Math.max(0, idx - 5), idx).trim();
    var pm = b.match(/[\u4e00-\u9fa5]{2,4}$/);
    return pm ? pm[0] : null;
  }

  function injectRateBtn(el, name) {
    if (el.querySelector('.scau-rate-btn')) return;
    var d = el.ownerDocument || document;
    var btn = d.createElement('span');
    btn.className = 'scau-rate-btn';
    btn.textContent = '查看评价';
    btn.title = '在华农宝查看「' + name + '」的评价';
    btn.setAttribute('data-teacher', name);
    btn.addEventListener('click', function (e) {
      e.stopPropagation(); e.preventDefault();
      DOM.open('http://bke.huanongbao.com/course/search.html?key=' + encodeURIComponent(this.getAttribute('data-teacher')), '_blank');
    });
    el.style.position = el.style.position || 'relative';
    el.appendChild(btn);
  }

  function scanTeachers(doc) {
    doc = doc || document;
    if (!doc.body) return 0;
    var toProc = [];
    var w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, null, false);
    var n;
    while ((n = w.nextNode())) {
      var el = n.parentElement;
      if (!el || processedEls.has(el)) continue;
      if (isScauEl(el)) continue;
      var t = n.textContent, name = null;
      if (TEACHER_RE.test(t)) name = extractName(t);
      if (!name && S.teacherNames.length) {
        for (var k = 0; k < S.teacherNames.length; k++) { if (t.indexOf(S.teacherNames[k]) !== -1) { name = S.teacherNames[k]; break; } }
      }
      if (name) { toProc.push({ e: el, n: name }); processedEls.add(el); }
    }
    for (var i = 0; i < toProc.length; i++) injectRateBtn(toProc[i].e, toProc[i].n);
    if (toProc.length > 0) log('注入' + toProc.length + '个评价按钮');
    return toProc.length;
  }
  function isScauEl(el) {
    var c = el;
    while (c) { if (c.classList && (c.classList.contains('scau-rate-btn') || c.classList.contains('scau-snipe-panel'))) return true; c = c.parentElement; }
    return false;
  }

  // ---- 抢课面板 ----
  function ensurePanel() {
    if (S.panel) return true;
    if (!DOM.document.body) return false;
    S.panel = DOM.document.createElement('div');
    S.panel.className = 'scau-snipe-panel';
    S.panel.innerHTML =
      '<div class="scau-snipe-header">' +
        '<span class="scau-snipe-title">抢课</span>' +
        '<span class="scau-snipe-toggle">_</span>' +
      '</div>' +
      '<div class="scau-snipe-body"></div>' +
      '<div class="scau-snipe-footer">' +
        '<p class="scau-snipe-disclaimer">' + esc(S.disclaimer) + '</p>' +
      '</div>';
    S.panel.querySelector('.scau-snipe-toggle').addEventListener('click', function () {
      var b = S.panel.querySelector('.scau-snipe-body');
      var t = S.panel.querySelector('.scau-snipe-toggle');
      if (b.style.display === 'none') { b.style.display = ''; t.textContent = '_'; }
      else { b.style.display = 'none'; t.textContent = '+'; }
    });
    DOM.document.body.appendChild(S.panel);
    log('面板已创建');
    return true;
  }

  function showPanel() {
    if (!S.panel) return;
    S.panel.style.display = '';
    S.cartOpen = true;
  }

  function renderPanel() {
    if (!S.panel) return;
    var body = S.panel.querySelector('.scau-snipe-body');
    var ids = Object.keys(S.snipeState);
    if (ids.length === 0) {
      body.innerHTML = '<div style="padding:12px;line-height:1.7;font-size:12px;color:#555;"><p style="margin:0 0 8px;font-weight:bold;color:#333;">抢课面板</p><p style="margin:0 0 4px;">1. 在选课页面选择课程加入购物车</p><p style="margin:0 0 4px;">2. 打开购物车后这里自动显示课程</p><p style="margin:0;color:#999;">当前购物车为空</p></div>';
      return;
    }
    var html = '<div class="scau-snipe-courses">';
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], s = S.snipeState[id];
      html += '<div class="scau-snipe-course"><span class="scau-snipe-course-name">' + esc(s.name) + '</span>' +
        (s.jxbmc ? '<span class="scau-snipe-course-jxb">' + esc(s.jxbmc) + '</span>' : '') +
        '<span class="scau-snipe-course-status" id="scau-st-' + id + '" style="color:#999">' + esc(s.lastMsg || '') + '</span></div>';
    }
    html += '</div>';
    var r = S.snipeRunning;
    html += '<div class="scau-snipe-ctrl"><div class="scau-snipe-ctrl-row">' +
      '<button class="scau-snipe-btn ' + (r ? 'scau-snipe-stop' : 'scau-snipe-start') + '" id="scau-snipe-all-btn">' + (r ? '停止抢课' : '一键抢课') + '</button>' +
      '<span class="scau-snipe-interval-wrap"><input type="number" class="scau-snipe-interval" id="scau-snipe-interval" value="' + S.snipeInterval + '" min="100" max="10000" step="100"><span class="scau-snipe-interval-unit">ms</span></span></div></div>';
    body.innerHTML = html;
    var btn = body.querySelector('#scau-snipe-all-btn');
    if (btn) btn.addEventListener('click', toggleAll);
    var inp = body.querySelector('#scau-snipe-interval');
    if (inp) inp.addEventListener('change', function () { var v = parseInt(this.value); S.snipeInterval = Math.max(100, Math.min(10000, isNaN(v) ? 1000 : v)); this.value = S.snipeInterval; });
  }

  function updateButton() {
    if (!S.panel) return;
    var btn = S.panel.querySelector('#scau-snipe-all-btn');
    if (!btn) return;
    btn.textContent = S.snipeRunning ? '停止抢课' : '一键抢课';
    btn.className = 'scau-snipe-btn ' + (S.snipeRunning ? 'scau-snipe-stop' : 'scau-snipe-start');
  }
  function updateStatus(id, text, color) {
    if (!S.panel) return;
    var el = S.panel.querySelector('#scau-st-' + id);
    if (el) { el.textContent = text || ''; if (color) el.style.color = color; }
  }

  function addSnipeItem(xkgwcb_id, info) {
    xkgwcb_id = String(xkgwcb_id || '').trim();
    if (!xkgwcb_id) return false;
    if (S.snipeState[xkgwcb_id]) return false;
    S.snipeState[xkgwcb_id] = { name: info.name, jxbmc: info.jxbmc || '', attempts: 0, lastMsg: '', inflight: false };
    log('  添加课程: ' + info.name + ' id=' + xkgwcb_id.substring(0, 8));
    renderPanel();
    return true;
  }

  function toggleAll() { S.snipeRunning ? stopAll() : startAll(); }
  function startAll() {
    var ids = Object.keys(S.snipeState);
    if (!ids.length) return;
    S.snipeRunning = true;
    for (var i = 0; i < ids.length; i++) { var s = S.snipeState[ids[i]]; s.attempts = 0; s.lastMsg = '等待...'; s.inflight = false; }
    renderPanel();
    log('[SNIPE] 开始, ' + ids.length + '门, ' + S.snipeInterval + 'ms');
    doSnipeAll();
  }
  function stopAll() {
    S.snipeRunning = false;
    if (S.snipeLoop) { clearTimeout(S.snipeLoop); S.snipeLoop = null; }
    log('[SNIPE] 已停止');
    renderPanel();
  }
  function doSnipeAll() {
    if (!S.snipeRunning) return;
    var ids = Object.keys(S.snipeState);
    if (!ids.length) { stopAll(); return; }
    var allDone = true;
    for (var i = 0; i < ids.length; i++) {
      var s = S.snipeState[ids[i]];
      if (s.lastMsg && s.lastMsg.indexOf('成功') !== -1) continue;
      if (s.inflight) { allDone = false; continue; }
      allDone = false;
      s.attempts++; s.lastMsg = '第' + s.attempts + '次...';
      updateStatus(ids[i], s.lastMsg, null);
      doSingle(ids[i]);
    }
    if (allDone) { S.snipeRunning = false; log('[SNIPE] 全部完成'); updateButton(); return; }
    S.snipeLoop = setTimeout(doSnipeAll, S.snipeInterval);
  }
  function doSingle(id) {
    var s = S.snipeState[id];
    if (!s || s.inflight) return;
    s.inflight = true;
    var xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl('/xsxk/zzxkyzbjk_xkBcZyZzxkYzbFromCart.html') + '?gnmkdm=N253512', true);
    xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      s.inflight = false;
      if (xhr.status === 200) {
        try { var r = JSON.parse(xhr.responseText); if (r && r[0]) { if (r[0].flag === '1') { s.lastMsg = '抢课成功!'; updateStatus(id, s.lastMsg, '#5cb85c'); log('[SNIPE] 成功: ' + s.name); } else { s.lastMsg = r[0].msg || ('第' + s.attempts + '次失败'); updateStatus(id, s.lastMsg, '#999'); } } } catch (e) { s.lastMsg = '解析异常'; updateStatus(id, s.lastMsg, '#f00'); }
      } else { s.lastMsg = 'HTTP ' + xhr.status; updateStatus(id, s.lastMsg, '#f00'); }
    };
    xhr.send('ids=' + encodeURIComponent(id));
  }

  // ---- 工具 ----
  function buildUrl(path) {
    var b = window._path || DOM._path || '/jwglxt';
    if (b.charAt(b.length - 1) === '/') b = b.slice(0, -1);
    return b + path;
  }
  function detectPath() {
    var w = DOM === window ? window : DOM;
    if (w._path) return;
    var ss = document.getElementsByTagName('script');
    for (var i = 0; i < ss.length; i++) { var m = (ss[i].textContent || '').match(/_path\s*=\s*["']([^"']+)["']/); if (m) { w._path = m[1]; return; } }
    w._path = '/jwglxt';
  }

  // ---- XHR/fetch 拦截 ----
  function interceptXHR() {
    var origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      var x = this;
      x.addEventListener('readystatechange', function () {
        if (x.readyState !== 4 || x.status !== 200) return;
        S.xhrCount++;
        var t = ''; try { t = x.responseText || ''; } catch (e) { return; }
        if (!t) return; t = t.trim();
        if (!t.startsWith('{') && !t.startsWith('[')) return;
        try { handleJson(JSON.parse(t)); } catch (e) {}
      });
      return origSend.apply(x, arguments);
    };
  }
  function interceptFetch() {
    if (typeof window.fetch === 'undefined') return;
    var orig = window.fetch;
    window.fetch = function () {
      return orig.apply(this, arguments).then(function (r) {
        r.clone().text().then(function (t) { if (!t) return; t = t.trim(); if (!t.startsWith('{') && !t.startsWith('[')) return; try { handleJson(JSON.parse(t)); } catch (e) {} }).catch(function () {});
        return r;
      });
    };
  }

  function handleJson(json) {
    var b4 = S.teacherNames.length;
    findTeachers(json);
    if (S.teacherNames.length > b4) { log('捕获教师: ' + b4 + '→' + S.teacherNames.length); tryScanAll(); }
    handleCart(json);
  }
  function handleCart(json) {
    if (!json || !json.items || !Array.isArray(json.items) || !json.items.length) return;
    var first = json.items[0];
    if (!first || !first.xkgwcb_id) return;
    log('检测到购物车数据: ' + json.items.length + ' 门');
    if (!ensurePanel()) { log('面板创建失败'); return; }
    showPanel();
    stopAll();
    S.snipeState = {};
    for (var i = 0; i < json.items.length; i++) {
      var it = json.items[i];
      if (it && it.xkgwcb_id) addSnipeItem(it.xkgwcb_id, { name: it.kcmc || '未知', jxbmc: it.jxbmc || '' });
    }
  }

  // ---- 扫描 ----
  function tryScanAll() {
    setTimeout(function () { scanTeachers(document); }, 200);
    try {
      var fs = document.querySelectorAll('iframe');
      for (var i = 0; i < fs.length; i++) {
        try { var fd = fs[i].contentDocument; if (fd) setTimeout(function (d) { return function () { scanTeachers(d); }; }(fd), 350); } catch (e) {}
      }
    } catch (e) {}
  }
  function startObs() {
    if (obs) return;
    if (!document.body) return;
    obs = new MutationObserver(function () { if (scanTimer) clearTimeout(scanTimer); scanTimer = setTimeout(function () { scanTeachers(document); tryScanAll(); }, 300); });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // ---- 初始化 ----
  function init() {
    detectPath();
    interceptXHR();
    interceptFetch();
    if (document.body) {
      startObs(); scanTeachers(document);
      [500, 1500, 3000, 5000].forEach(function (d) { setTimeout(function () { scanTeachers(document); tryScanAll(); }, d); });
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        startObs(); scanTeachers(document);
        [500, 1500, 3000].forEach(function (d) { setTimeout(function () { scanTeachers(document); tryScanAll(); }, d); });
      });
    }
    log('init done. top=' + IS_TOP + ' xhr=' + S.xhrCount + ' t=' + S.teacherNames.length);
  }
  init();
})();
