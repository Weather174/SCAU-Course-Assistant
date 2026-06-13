(function () {
  'use strict';

  var DEBUG = false;
  function log() {
    if (DEBUG) console.log('[SCAU-评价]', Array.prototype.slice.call(arguments).join(' '));
  }

  log('content.js 加载');

  var url = chrome.runtime.getURL('inject.js');
  log('inject.js 路径:', url);

  var script = document.createElement('script');
  script.src = url;
  script.onload = function () {
    log('inject.js 注入成功');
    this.remove();
  };
  script.onerror = function (e) {
    log('inject.js 注入失败!', JSON.stringify({ type: e.type, message: e.message || '未知错误' }));
    fallbackInject();
  };

  var target = document.head || document.documentElement;
  if (target) {
    target.appendChild(script);
    log('script 标签已添加到', target.tagName);
  } else {
    log('无 head 和 documentElement，等待 DOMContentLoaded');
    document.addEventListener('DOMContentLoaded', function () {
      (document.head || document.documentElement).appendChild(script);
    });
  }

  function fallbackInject() {
    log('尝试 fallback 内联注入');
    fetch(url)
      .then(function (r) { return r.text(); })
      .then(function (code) {
        var s = document.createElement('script');
        s.textContent = code;
        (document.head || document.documentElement).appendChild(s);
        log('fallback 内联注入完成');
      })
      .catch(function (err) {
        log('fallback 也失败了:', err.message);
      });
  }
})();
