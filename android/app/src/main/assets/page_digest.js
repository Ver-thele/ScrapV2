// SPEC §14 PAGE: 쇼핑몰 페이지(신뢰하지 않는 데이터)에서 서버 분석기가 읽는 단서만 잘라 작은 HTML로 만든다.
// 서버의 parsePage(src/server/extractor/htmlParse.ts)가 그대로 읽을 수 있는 모양: <title>, <meta>, JSON-LD, __NEXT_DATA__, 본문 텍스트.
// 반환: JSON 문자열 {finalUrl, html, signals}
(function () {
  var MAX_LD = 30000, MAX_NEXT = 20000, MAX_TEXT = 20000;
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function all(sel) {
    return Array.prototype.slice.call(document.querySelectorAll(sel));
  }
  var head = [];
  var title = document.title || "";
  head.push("<title>" + esc(title) + "</title>");
  var ogTitle = false;
  all("meta[property],meta[name]").forEach(function (m) {
    var k = m.getAttribute("property") || m.getAttribute("name");
    var c = m.getAttribute("content");
    if (!k || c == null) return;
    if (k.toLowerCase() === "og:title" && c.trim()) ogTitle = true;
    head.push('<meta property="' + esc(k) + '" content="' + esc(c) + '">');
  });
  var ldProduct = false;
  all('script[type="application/ld+json"]').forEach(function (s) {
    var t = (s.textContent || "").slice(0, MAX_LD);
    if (/"@type"\s*:\s*(\[[^\]]*)?"Product"/.test(t)) ldProduct = true;
    head.push('<script type="application/ld+json">' + t.replace(/<\/script/gi, "<\\/script") + "</script>");
  });
  var nd = document.getElementById("__NEXT_DATA__");
  if (nd) {
    head.push('<script id="__NEXT_DATA__" type="application/json">' +
      (nd.textContent || "").slice(0, MAX_NEXT).replace(/<\/script/gi, "<\\/script") + "</script>");
  }
  var text = ((document.body && document.body.innerText) || "").replace(/\n{3,}/g, "\n\n").slice(0, MAX_TEXT);
  var price = /\d{1,3}(,\d{3})+\s*원|\d{4,}\s*원/.test(text);
  var html = "<html><head>" + head.join("\n") + "</head><body>" + esc(text).replace(/\n/g, "<br>\n") + "</body></html>";
  return JSON.stringify({
    finalUrl: location.href,
    html: html,
    signals: { jsonLdProduct: ldProduct, ogTitle: ogTitle, price: price, textLength: text.length, title: title.slice(0, 80) }
  });
})();
