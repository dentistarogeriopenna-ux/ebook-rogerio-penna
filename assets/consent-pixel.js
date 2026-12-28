/*!
 * /assets/consent-pixel.js — Consentimento de cookies + Meta Pixel + preparação CAPI.
 *
 * Regras:
 *  - Brasil / rotas fora de /en/ e /es/ (LGPD): o Pixel 1260712746787206 dispara PageView,
 *    ViewContent e InitiateCheckout imediatamente no carregamento. O aviso permanece visível
 *    com opção de recusar/revogar. Se o visitante recusar, o Pixel é desligado.
 *  - /en/ e /es/ (GDPR / LSSI): opt-in estrito. Antes de "Accept all" / "Aceptar todo",
 *    o script da Meta (connect.facebook.net/fbevents.js) NÃO é carregado e nenhum evento é enviado.
 *  - A escolha fica em localStorage (penna_cookie_consent_v1) com versão e data/hora.
 *  - Clique em checkout: InitiateCheckout com eventID ic_<ts>_<rand>.
 *  - Páginas de obrigado: Purchase com eventID pur_<ts>_<rand> (uma vez por sessão).
 *  - UTMs, fbclid, sck e src da URL são anexados a todo link pay.kiwify.com.br / pay.kiwify.com / pay.hotmart.com.
 *  - window.PENNA_CAPI: camada configurável. O endpoint fica DESATIVADO por padrão
 *    (window.PENNA_CAPI_ENDPOINT vazio). Quando um Worker/Hotmart CAPI for publicado, basta definir
 *    window.PENNA_CAPI_ENDPOINT antes deste script: os eventos saem com o MESMO event_id do Pixel.
 *
 * Configuração por página (atributos no <html>):
 *  data-penna-lang="pt|en|es"  data-penna-vc="1"  data-penna-purchase="1"
 *  data-penna-content-name  data-penna-content-category  data-penna-currency  data-penna-value
 *  data-penna-checkout="https://..."  (opcional: destino dos botões marcados data-penna-checkout)
 */
(function (w, d) {
  "use strict";

  var PIXEL_ID = "1260712746787206";
  var STORE_KEY = "penna_cookie_consent_v1";
  var VERSION = 1;
  var html = d.documentElement;
  var lang = (html.getAttribute("data-penna-lang") || (html.lang || "pt").slice(0, 2)).toLowerCase();
  if (lang !== "en" && lang !== "es") lang = "pt";

  var path = (w.location.pathname || "/").toLowerCase();
  var isStrictEU = lang === "en" || lang === "es" ||
    path === "/en" || path.indexOf("/en/") === 0 ||
    path === "/es" || path.indexOf("/es/") === 0;

  var CHECKOUT_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "sck", "src"];

  var T = {
    pt: {
      title: "Cookies e privacidade",
      text: "Usamos cookies necessários para o site funcionar. Nas páginas em português, o Pixel da Meta já está ativo para medir visitas e melhorar nossos anúncios. Você pode recusar os cookies não essenciais ou mudar sua escolha quando quiser.",
      accept: "Continuar",
      reject: "Recusar e revogar",
      prefs: "Preferências de cookies",
      more: "Política de Privacidade",
      moreHref: "/privacidade",
      saved: "Sua escolha atual: "
    },
    en: {
      title: "Cookies & privacy",
      text: "We use necessary cookies to make this site work. With your permission, we also use the Meta Pixel to measure visits and improve our ads. You can accept, reject, or change your choice at any time.",
      accept: "Accept all",
      reject: "Reject non-essential",
      prefs: "Cookie Preferences",
      more: "Privacy Policy",
      moreHref: "/privacy",
      saved: "Your current choice: "
    },
    es: {
      title: "Cookies y privacidad",
      text: "Usamos cookies necesarias para que el sitio funcione. Con tu autorización, también usamos el píxel de Meta para medir visitas y mejorar nuestros anuncios. Puedes aceptar, rechazar o cambiar tu elección cuando quieras.",
      accept: "Aceptar todo",
      reject: "Rechazar las no esenciales",
      prefs: "Preferencias de cookies",
      more: "Política de privacidad",
      moreHref: "/privacy",
      saved: "Tu elección actual: "
    }
  }[lang];

  /* ---------- armazenamento ---------- */
  function readConsent() {
    try {
      var raw = w.localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || o.version !== VERSION || typeof o.marketing !== "boolean") return null;
      return o;
    } catch (e) { return null; }
  }
  function writeConsent(marketing) {
    var o = { version: VERSION, marketing: !!marketing, necessary: true, ts: new Date().toISOString() };
    try { w.localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) {}
    return o;
  }
  function canTrackMarketing() {
    var c = readConsent();
    if (c) return c.marketing === true;
    return !isStrictEU;
  }

  /* ---------- utilidades ---------- */
  function rand() {
    var b = new Uint8Array(6);
    if (w.crypto && w.crypto.getRandomValues) w.crypto.getRandomValues(b);
    else for (var i = 0; i < 6; i++) b[i] = Math.floor(Math.random() * 256);
    var s = "";
    for (var j = 0; j < 6; j++) s += (b[j] + 0x100).toString(16).slice(1);
    return s;
  }
  function eventId(prefix) { return prefix + "_" + Date.now() + "_" + rand(); }
  function cookie(name) {
    var m = d.cookie.match(new RegExp("(?:^|; )" + name.replace(/[.$?*|{}()[\]\\/+^]/g, "\\$&") + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : undefined;
  }
  function param(name) {
    try { return new URLSearchParams(w.location.search).get(name) || undefined; } catch (e) { return undefined; }
  }
  function fbc() {
    var existing = cookie("_fbc");
    if (existing) return existing;
    var fbclid = param("fbclid");
    return fbclid ? "fb.1." + Date.now() + "." + fbclid : undefined;
  }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? undefined : n; }
  function pageData() {
    var o = {};
    var cn = html.getAttribute("data-penna-content-name");
    var cc = html.getAttribute("data-penna-content-category");
    var cur = html.getAttribute("data-penna-currency");
    var val = num(html.getAttribute("data-penna-value"));
    if (cn) o.content_name = cn;
    if (cc) o.content_category = cc;
    if (cur) o.currency = cur;
    if (val !== undefined) o.value = val;
    return o;
  }
  function utmData() {
    var o = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src", "sck"].forEach(function (k) {
      var v = param(k);
      if (v) o[k] = v;
    });
    return o;
  }
  function externalId() {
    try {
      var k = "penna_external_id";
      var v = w.localStorage.getItem(k);
      if (!v) { v = "ext_" + Date.now() + "_" + rand(); w.localStorage.setItem(k, v); }
      return v;
    } catch (e) { return undefined; }
  }

  /* ---------- Pixel ---------- */
  var pixelReady = false;
  function loadPixel() {
    if (pixelReady || !canTrackMarketing()) return;
    pixelReady = true;
    if (!w.fbq) {
      var n = (w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); });
      if (!w._fbq) w._fbq = n;
      n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
      var t = d.createElement("script");
      t.async = true;
      t.src = "https://connect.facebook.net/en_US/fbevents.js";
      var s = d.getElementsByTagName("script")[0];
      s.parentNode.insertBefore(t, s);
    }
    var ext = externalId();
    if (ext) w.fbq("init", PIXEL_ID, { external_id: ext });
    else w.fbq("init", PIXEL_ID);
    w.fbq("track", "PageView", {}, { eventID: capi.pageViewEventId });
    capi._send("PageView", capi.pageViewEventId, {});
    if (html.getAttribute("data-penna-vc") === "1") {
      var vc = pageData();
      w.fbq("track", "ViewContent", vc, { eventID: capi.viewContentEventId });
      capi._send("ViewContent", capi.viewContentEventId, vc);
    }
    if (html.getAttribute("data-penna-purchase") === "1") firePurchase();
  }

  /* ---------- CAPI (preparação) ---------- */
  var capi = {
    pixelId: PIXEL_ID,
    endpoint: w.PENNA_CAPI_ENDPOINT || "",
    pageViewEventId: eventId("pv"),
    viewContentEventId: eventId("vc"),
    lastInitiateCheckoutEventId: null,
    lastPurchaseEventId: null,
    hasMarketingConsent: canTrackMarketing,
    getIds: function () { return { fbp: cookie("_fbp"), fbc: fbc(), external_id: canTrackMarketing() ? externalId() : undefined }; },
    newEventId: eventId,
    _send: function (eventName, id, customData) {
      if (!this.endpoint || !canTrackMarketing()) return false;
      var ids = this.getIds();
      var payload = {
        event_name: eventName,
        event_id: id,
        event_time: Math.floor(Date.now() / 1000),
        event_source_url: w.location.href,
        action_source: "website",
        pixel_id: PIXEL_ID,
        user_data: { fbp: ids.fbp, fbc: ids.fbc, external_id: ids.external_id },
        custom_data: customData || {}
      };
      if (w.PENNA_CAPI_TEST_EVENT_CODE) payload.test_event_code = w.PENNA_CAPI_TEST_EVENT_CODE;
      try {
        w.fetch(this.endpoint, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }).catch(function () {});
      } catch (e) {}
      return true;
    },
    track: function (eventName, customData, id) {
      if (!canTrackMarketing()) return null;
      var prefix = { InitiateCheckout: "ic", Purchase: "pur", ViewContent: "vc", PageView: "pv", Lead: "lead" }[eventName] || "ev";
      var eid = id || eventId(prefix);
      try { if (typeof w.fbq === "function") w.fbq("track", eventName, customData || {}, { eventID: eid }); } catch (e) {}
      this._send(eventName, eid, customData || {});
      return eid;
    },
    initiateCheckout: function (extra) {
      var data = pageData();
      var u = utmData();
      for (var k in u) data[k] = u[k];
      if (extra && typeof extra === "object") for (var k2 in extra) data[k2] = extra[k2];
      var id = this.track("InitiateCheckout", data);
      if (id) {
        this.lastInitiateCheckoutEventId = id;
        try { w.sessionStorage.setItem("penna_last_ic_event_id", id); } catch (e) {}
      }
      return id;
    },
    purchase: function (extra) {
      var data = pageData();
      if (extra && typeof extra === "object") for (var k in extra) data[k] = extra[k];
      var id = this.track("Purchase", data);
      if (id) this.lastPurchaseEventId = id;
      return id;
    }
  };
  w.PENNA_CAPI = capi;
  w.pennaTrack = function (name, data) { return capi.track(name, data); };

  function firePurchase() {
    var key = "penna_purchase_sent:" + w.location.pathname;
    try { if (w.sessionStorage.getItem(key)) return; } catch (e) {}
    var id = capi.purchase();
    if (id) { try { w.sessionStorage.setItem(key, id); } catch (e) {} }
  }

  /* ---------- checkout: UTMs + fbclid ---------- */
  function isCheckoutHref(href) {
    return /pay\.kiwify\.com|kiwify\.com\.br\/|pay\.hotmart\.com|hotmart\.com/i.test(href || "");
  }
  function decorateAnchor(a) {
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (!isCheckoutHref(href) && !(a.href && isCheckoutHref(a.href))) return;
    try {
      var incoming = new URLSearchParams(w.location.search);
      var u = new URL(a.href, w.location.href);
      CHECKOUT_PARAMS.forEach(function (k) {
        var v = incoming.get(k);
        if (v && !u.searchParams.has(k)) u.searchParams.set(k, v);
      });
      a.href = u.toString();
    } catch (e) {}
  }
  function decorateCheckoutLinks() {
    var list = d.querySelectorAll("a[href*='pay.kiwify.com'], a[href*='pay.hotmart.com'], a[href*='hotmart.com'], a[data-penna-checkout]");
    for (var i = 0; i < list.length; i++) decorateAnchor(list[i]);
  }
  function isCheckoutLink(a) {
    if (!a) return false;
    if (a.hasAttribute("data-penna-checkout")) return true;
    var href = a.getAttribute("href") || a.href || "";
    return isCheckoutHref(href);
  }
  function onClick(ev) {
    var node = ev.target;
    var el = node && node.closest ? node.closest("a,button") : null;
    if (!el) return;
    if (el.id === "kiwify-upsell-trigger-23scIs5" || isCheckoutLink(el)) {
      if (el.tagName === "A") decorateAnchor(el);
      var extra = null;
      if (el.id === "kiwify-upsell-trigger-23scIs5") extra = { value: 297, currency: "BRL", content_name: "Coleção Executiva · 5 Aulas Clínica Rica" };
      capi.initiateCheckout(extra);
      // Botões da /es/ marcados com data-penna-checkout e destino configurado no <html>.
      if (el.hasAttribute("data-penna-checkout")) {
        var dest = el.getAttribute("data-penna-checkout") || html.getAttribute("data-penna-checkout") || "";
        if (dest && (!el.getAttribute("href") || el.getAttribute("href").charAt(0) === "#")) {
          try {
            var url = new URL(dest, w.location.href);
            var incoming = new URLSearchParams(w.location.search);
            CHECKOUT_PARAMS.forEach(function (k) {
              var v = incoming.get(k);
              if (v && !url.searchParams.has(k)) url.searchParams.set(k, v);
            });
            if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1) return;
            ev.preventDefault();
            var next = url.toString();
            w.setTimeout(function () { w.location.assign(next); }, 300);
          } catch (e) {}
          return;
        }
      }
      // Links reais de checkout: pequena espera para o InitiateCheckout sair antes da navegação.
      if (el.tagName === "A" && isCheckoutHref(el.href || el.getAttribute("href") || "")) {
        if (ev.defaultPrevented || ev.button !== 0) return;
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        if (el.target && el.target !== "_self") return;
        ev.preventDefault();
        var destHref = el.href;
        w.setTimeout(function () { w.location.assign(destHref); }, 300);
      }
    }
  }

  /* ---------- banner ---------- */
  var banner = null;
  function css() {
    if (d.getElementById("penna-consent-css")) return;
    var s = d.createElement("style");
    s.id = "penna-consent-css";
    s.textContent =
      ".penna-cc{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:720px;margin:0 auto;background:#17151a;color:#e6dfd1;border:1px solid rgba(201,168,106,.55);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.55);padding:18px 18px 16px;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14.5px;line-height:1.5;box-sizing:border-box}" +
      ".penna-cc *{box-sizing:border-box}" +
      ".penna-cc h2{margin:0 0 6px;font-family:'Cormorant Garamond',Georgia,serif;font-weight:600;font-size:22px;color:#f3ead7;line-height:1.2}" +
      ".penna-cc p{margin:0 0 12px;color:#d8cdb8}" +
      ".penna-cc a{color:#e2c48a;text-decoration:underline;text-underline-offset:3px}" +
      ".penna-cc .penna-cc-actions{display:flex;flex-wrap:wrap;gap:10px}" +
      ".penna-cc button{flex:1 1 200px;min-height:46px;padding:11px 16px;border-radius:6px;border:1px solid #c9a86a;background:transparent;color:#e2c48a;font:600 15px Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;cursor:pointer;letter-spacing:.02em}" +
      ".penna-cc button:focus-visible{outline:2px solid #f3ead7;outline-offset:2px}" +
      ".penna-cc .penna-cc-status{margin:10px 0 0;font-size:13px;color:#b3a992}" +
      ".penna-legal-links{margin-top:12px;display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center;align-items:center}" +
      ".penna-legal-links a,.penna-legal-links button{color:inherit;background:none;border:0;padding:0;font:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer}" +
      ".penna-legal-links a:hover,.penna-legal-links button:hover{color:#e2c48a}" +
      "@media(max-width:819px){.penna-cc{bottom:84px}}" +
      "@media(max-width:480px){.penna-cc{left:8px;right:8px;padding:14px}.penna-cc button{flex-basis:100%}}";
    d.head.appendChild(s);
  }
  function hideBanner() { if (banner && banner.parentNode) banner.parentNode.removeChild(banner); banner = null; }
  function showBanner(fromPrefs) {
    css();
    hideBanner();
    banner = d.createElement("div");
    banner.className = "penna-cc";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-modal", "false");
    banner.setAttribute("aria-labelledby", "penna-cc-title");
    banner.setAttribute("data-penna-consent-banner", "1");
    var current = readConsent();
    var status = fromPrefs && current ? '<p class="penna-cc-status">' + T.saved + (current.marketing ? T.accept : T.reject) + "</p>" : "";
    banner.innerHTML =
      '<h2 id="penna-cc-title">' + T.title + "</h2>" +
      "<p>" + T.text + ' <a href="' + T.moreHref + '">' + T.more + "</a></p>" +
      '<div class="penna-cc-actions">' +
      '<button type="button" data-penna-consent="accept">' + T.accept + "</button>" +
      '<button type="button" data-penna-consent="reject">' + T.reject + "</button>" +
      "</div>" + status;
    d.body.appendChild(banner);
    banner.querySelector('[data-penna-consent="accept"]').addEventListener("click", function () { accept(); });
    banner.querySelector('[data-penna-consent="reject"]').addEventListener("click", function () { reject(); });
  }
  function accept() {
    writeConsent(true);
    hideBanner();
    loadPixel();
  }
  function reject() {
    var was = canTrackMarketing();
    writeConsent(false);
    hideBanner();
    if (was && pixelReady) {
      ["_fbp", "_fbc"].forEach(function (n) {
        var host = w.location.hostname;
        var parts = host.split(".");
        var base = parts.length > 2 ? parts.slice(-2).join(".") : host;
        d.cookie = n + "=; Max-Age=0; path=/";
        d.cookie = n + "=; Max-Age=0; path=/; domain=." + base;
      });
      try { w.localStorage.removeItem("penna_external_id"); } catch (e) {}
      w.location.reload();
    }
  }
  function openPrefs(ev) { if (ev) ev.preventDefault(); showBanner(true); }

  function wirePrefs() {
    css();
    var list = d.querySelectorAll("[data-penna-cookie-prefs]");
    for (var i = 0; i < list.length; i++) list[i].addEventListener("click", openPrefs);
  }

  function start() {
    wirePrefs();
    decorateCheckoutLinks();
    d.addEventListener("click", onClick, true);
    var c = readConsent();
    if (!isStrictEU) {
      if (!c || c.marketing) loadPixel();
      if (!c) showBanner(false);
    } else {
      if (!c) showBanner(false);
      else if (c.marketing) loadPixel();
    }
  }

  w.PENNA_CONSENT = { open: openPrefs, accept: accept, reject: reject, read: readConsent, key: STORE_KEY, isStrictEU: isStrictEU };

  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", start);
  else start();
})(window, document);
