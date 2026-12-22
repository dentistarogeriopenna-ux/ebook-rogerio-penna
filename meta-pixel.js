/*!
 * Meta Pixel — ponto único de configuração do site.
 *
 * TROQUE SOMENTE o valor de PENNA_META_PIXEL_ID quando o Pixel novo
 * "PENNA Education" for criado no Business Manager.
 *
 * ID atual (legado): 1337487156833971
 *
 * Este arquivo carrega o Pixel e faz fbq('init').
 * Ele NÃO dispara PageView: nas páginas com /lp-capi-snippet.js o PageView
 * sai de lá, com eventID, para o Pixel e o CAPI deduplicarem.
 *
 * Os blocos <noscript> ainda repetem o ID no HTML, porque o fallback sem
 * JavaScript não consegue ler este arquivo. Ao trocar o Pixel, atualize
 * também o id= desses blocos <noscript>.
 */
(function (w, d) {
  "use strict";

  var PENNA_META_PIXEL_ID = "1337487156833971";
  w.PENNA_META_PIXEL_ID = PENNA_META_PIXEL_ID;

  if (!w.fbq) {
    var n = (w.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    });
    if (!w._fbq) w._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    var t = d.createElement("script");
    t.async = true;
    t.src = "https://connect.facebook.net/en_US/fbevents.js";
    var s = d.getElementsByTagName("script")[0];
    s.parentNode.insertBefore(t, s);
  }

  w.fbq("init", PENNA_META_PIXEL_ID);
})(window, document);
