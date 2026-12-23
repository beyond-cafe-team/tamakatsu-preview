// アクセス解析（Google アナリティクス4）
// site-config.js の gaMeasurementId が空のときは、何も読み込まず、何も送らない。
// 個人情報は送らない。URL は utm_ 以外のパラメータ（シェアURLのニックネームなど）を落としてから送る。
(function () {
  'use strict';
  var cfg = window.TAMAKATSU_CONFIG || {};
  var id = String(cfg.gaMeasurementId || '').trim();
  window.tamaTrack = function () {};
  // どの媒体のリンクから来たか（開いたときの utm_source）
  try { window.tamaUtm = (new URL(location.href).searchParams.get('utm_source') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40); } catch (e) { window.tamaUtm = ''; }
  if (!/^G-[A-Z0-9]+$/.test(id)) return;

  function clean(url) {
    try {
      var u = new URL(url);
      var keep = new URLSearchParams();
      u.searchParams.forEach(function (v, k) { if (k.indexOf('utm_') === 0) keep.append(k, v); });
      var q = keep.toString();
      return u.origin + u.pathname + (q ? '?' + q : '');
    } catch (e) { return ''; }
  }

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('set', { page_location: clean(location.href), page_referrer: clean(document.referrer) });
  gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
  document.head.appendChild(s);

  window.tamaTrack = function (name, params) { gtag('event', name, params || {}); };

  // 公式LINE・面談のリンクが押された回数
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (href && href === cfg.consultLineUrl) window.tamaTrack('consult_click');
    else if (href && href === cfg.officialLineUrl) window.tamaTrack('line_click');
  }, true);

  // 解析していることを、ページの下に表示する
  document.addEventListener('DOMContentLoaded', function () {
    var p = document.createElement('p');
    p.style.cssText = 'margin:0;padding:8px 16px 96px;text-align:center;font-size:11px;line-height:1.7;opacity:.7';
    p.textContent = 'このサイトは、利用状況を知るためにGoogleアナリティクス（Cookie）を使っています。お名前やメールアドレスは送りません。';
    document.body.appendChild(p);
  });
})();
