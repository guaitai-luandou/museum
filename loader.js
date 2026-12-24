/* 《21克博物馆》R12 网页版加载层：只管加载，不改剧情/画面/音频/存档。
   - 首屏只下标题必需资源；其余图片按章节顺序后台排队加载（2 并发）。
   - 游戏运行中临时需要的图片立即加载。
   - 图片 / 音频 / fetch 失败自动重试 3 次（带缓存穿透参数）。
   - Service Worker 缓存已下资源，断网/弱网重试由 sw.js 兜底。 */
(function () {
  'use strict';
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  var PRIORITY = ['him.jpeg', 'xue.jpeg', 'rain-house.jpeg', 'collection.jpeg',
    'study.jpeg', 'menni.jpeg', 'her.jpeg', 'count.jpeg', 'masque-faces.jpeg',
    'gallery-wall.jpeg', 'gallery-frames.png'];
  function rank(url) { var i = PRIORITY.indexOf(url); return i < 0 ? 100 : i; }

  var queue = [], active = 0, started = false, beginAt = 0;
  function pump() {
    if (!started) return;
    while (active < 2 && queue.length) {
      queue.sort(function (a, b) { return rank(a.url) - rank(b.url); });
      var job = queue.shift(); active++;
      job.run(function () { active--; pump(); });
    }
  }
  function begin() {
    if (started) return; started = true; beginAt = performance.now(); pump();
  }
  window.addEventListener('load', function () { setTimeout(begin, 600); });
  window.addEventListener('pointerdown', begin, { once: true });

  var imgDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  var OrigImage = window.Image;

  function loadWithRetry(img, url, done) {
    var n = 0;
    (function attempt() {
      function cleanup() {
        img.removeEventListener('load', ok);
        img.removeEventListener('error', bad);
      }
      function ok() { cleanup(); if (done) done(); }
      function bad() {
        cleanup();
        if (++n <= 3) setTimeout(attempt, 600 * n);
        else if (done) done();
      }
      img.addEventListener('load', ok);
      img.addEventListener('error', bad);
      imgDesc.set.call(img, n ? url + (url.indexOf('?') < 0 ? '?' : '&') + 'r=' + n : url);
    })();
  }

  window.Image = function (w, h) {
    var img = new OrigImage(w, h);
    Object.defineProperty(img, 'src', {
      configurable: true, enumerable: true,
      get: function () { return imgDesc.get.call(img); },
      set: function (v) {
        v = String(v);
        if (!v || v.indexOf('data:') === 0 || v.indexOf('glass-foyer') >= 0) {
          imgDesc.set.call(img, v); return;
        }
        var url = v.split('?')[0];
        if (started && performance.now() - beginAt > 1500) {
          loadWithRetry(img, url, null); /* 运行中按需图：立即加载 */
        } else {
          queue.push({ url: url, run: function (done) { loadWithRetry(img, url, done); } });
          pump();
        }
      }
    });
    return img;
  };
  window.Image.prototype = OrigImage.prototype;

  /* 章节选择页的 CSS 背景图：排在后台队列尾部预热 */
  window.addEventListener('load', function () {
    ['gallery-wall.jpeg', 'gallery-frames.png'].forEach(function (url) {
      queue.push({ url: url, run: function (done) {
        var im = new OrigImage(); loadWithRetry(im, url, done);
      }});
    });
    pump();
  });

  /* fetch 重试（sfx 音效走 fetch） */
  var origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/\.(mp3|m4a|jpeg|png)(\?|$)/.test(url)) return origFetch(input, init);
    var n = 0;
    function delay() { return new Promise(function (r) { setTimeout(r, 600 * n); }); }
    function attempt() {
      var u = n ? url + (url.indexOf('?') < 0 ? '?' : '&') + 'r=' + n : url;
      return origFetch(u, init).then(function (res) {
        if (!res.ok && n < 3) { n++; return delay().then(attempt); }
        return res;
      }).catch(function (err) {
        if (n < 3) { n++; return delay().then(attempt); }
        throw err;
      });
    }
    return attempt();
  };

  /* 音频（m4a 歌曲）失败重试 */
  var mediaDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  if (mediaDesc && mediaDesc.set) {
    Object.defineProperty(HTMLMediaElement.prototype, 'src', {
      configurable: true, enumerable: true,
      get: function () { return mediaDesc.get.call(this); },
      set: function (v) {
        var el = this, url = String(v || '');
        mediaDesc.set.call(el, v);
        if (!/\.(m4a|mp3)(\?|$)/.test(url)) return;
        var base = url.split('?')[0], n = 0;
        el.addEventListener('error', function onErr() {
          if (mediaDesc.get.call(el).indexOf(base) < 0) {
            el.removeEventListener('error', onErr); return;
          }
          if (++n > 3) { el.removeEventListener('error', onErr); return; }
          setTimeout(function () {
            mediaDesc.set.call(el, base + '?r=' + n);
            try { el.load(); } catch (e) {}
          }, 600 * n);
        });
      }
    });
  }
})();
