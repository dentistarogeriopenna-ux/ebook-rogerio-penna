/*!
 * lp-capi-snippet.js — Pixel (browser) + CAPI (server-side) com o MESMO event_id (deduplicação na Meta).
 * Instalado em https://ebookrogeriopenna.com.br/ e https://ebookrogeriopenna.com.br/upsell/.
 *
 * Pré-requisitos: o Pixel da Meta (fbq) já carregado na página e o endpoint
 * POST /api/capi/event publicado no Worker penna-warroom-api com META_PIXEL_ID + META_CAPI_ACCESS_TOKEN.
 *
 * Uso:
 *   <script src="/lp-capi-snippet.js" defer><\/script>
 *   // PageView automático ao carregar (desligue com window.PENNA_CAPI_AUTO_PAGEVIEW = false antes do script)
 *   pennaTrack("InitiateCheckout", { value: 97, currency: "BRL" });
 *   pennaTrack("Lead", {}, { email: "...", phone: "..." }); // opcional; o Worker faz o SHA-256
 */
(function (w, d) {
  "use strict";

  var ENDPOINT = w.PENNA_CAPI_ENDPOINT || "https://penna-warroom-api.pennaclinics.workers.dev/api/capi/event";
  var ALLOWED = { PageView: 1, ViewContent: 1, InitiateCheckout: 1, Lead: 1 };

  function cookie(name) {
    var m = d.cookie.match(new RegExp("(?:^|; )" + name.replace(/[.$?*|{}()[\]\\/+^]/g, "\\$&") + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : undefined;
  }

  function uuid() {
    if (w.crypto && typeof w.crypto.randomUUID === "function") return w.crypto.randomUUID();
    var b = new Uint8Array(16);
    if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    var h = [];
    for (var j = 0; j < 16; j++) h.push((b[j] + 0x100).toString(16).slice(1));
    return h.slice(0, 4).join("") + "-" + h.slice(4, 6).join("") + "-" + h.slice(6, 8).join("") + "-" + h.slice(8, 10).join("") + "-" + h.slice(10).join("");
  }

  function fbcFromUrl() {
    var existing = cookie("_fbc");
    if (existing) return existing;
    var m = w.location.search.match(/[?&]fbclid=([^&#]+)/);
    return m ? "fb.1." + Date.now() + "." + decodeURIComponent(m[1]) : undefined;
  }

  /**
   * Dispara o evento no Pixel do navegador e no CAPI com o mesmo event_id.
   * @returns {string|null} event_id usado (ou null se o evento não for permitido)
   */
  function pennaTrack(eventName, customData, userData) {
    if (!ALLOWED[eventName]) return null;
    var eventId = eventName.toLowerCase() + "." + uuid();
    var data = customData && typeof customData === "object" ? customData : {};

    try {
      if (typeof w.fbq === "function") w.fbq("track", eventName, data, { eventID: eventId });
    } catch (e) {
      /* Pixel bloqueado por adblock: o CAPI abaixo ainda envia */
    }

    var payload = {
      event_name: eventName,
      event_id: eventId,
      event_source_url: w.location.href,
      fbp: cookie("_fbp"),
      fbc: fbcFromUrl(),
      custom_data: data,
    };
    if (userData && typeof userData === "object") payload.user_data = userData;
    if (w.PENNA_CAPI_TEST_EVENT_CODE) payload.test_event_code = w.PENNA_CAPI_TEST_EVENT_CODE;

    try {
      w.fetch(ENDPOINT, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(function () {});
    } catch (e) {
      /* nunca quebra a página */
    }
    return eventId;
  }

  w.pennaTrack = pennaTrack;

  function autoPageView() {
    if (w.PENNA_CAPI_AUTO_PAGEVIEW === false) return;
    pennaTrack("PageView");
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", autoPageView);
  else autoPageView();
})(window, document);
