/* Fırsat Stüdyosu · sayfa okuyucu (sürüm 3)
 * Açılmış bir ürün sayfasından ad, fiyat, eski fiyat ve fotoğrafı okur.
 * Android uygulaması (gizli WebView) ve Chrome eklentisi (arka plan sekmesi) bunu sayfanın içinde çalıştırır.
 * Kullanım: firsatOku(document, location.href) → { url, title, price, old, currency, image, urun, blocked, ogType }
 */
function firsatOku(doc, href) {
  var out = { url: href || '', title: '', price: '', old: '', currency: '', image: '', urun: false, blocked: false, ogType: '' };
  var q = function (s) { try { return doc.querySelector(s); } catch (e) { return null; } };
  var txt = function (el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; };
  var meta = function (n) {
    var el = q('meta[property="' + n + '"]') || q('meta[name="' + n + '"]') || q('meta[itemprop="' + n + '"]');
    return el ? String(el.getAttribute('content') || '').trim() : '';
  };
  var abs = function (u) { try { return u ? new URL(u, href).href : ''; } catch (e) { return u || ''; } };
  // Mağaza logosu, ikon ya da genel paylaşım görseli ürün fotoğrafı değildir
  var logoMu = function (u) { return !u || /logo|favicon|sprite|placeholder|default[-_.]|no[-_]?image|og[-_]?image|share[-_]?image|social|apple-touch|icon[-_.]|\/static\/(img|images|assets)\//i.test(u); };
  var imgSrc = function (el) { return el ? (el.getAttribute('data-original') || el.getAttribute('data-src') || el.getAttribute('data-zoom-image') || el.getAttribute('content') || el.getAttribute('href') || el.getAttribute('src') || '') : ''; };
  var urunAdresi = /hepsiburada\.com\/[^?#]*-pm?-[a-z0-9]{6,}|amazon\.[a-z.]+\/(?:[^?#]*\/)?(?:dp|gp\/product)\/[a-z0-9]{10}|n11\.com\/urun\/|incehesap\.com\/[^?#]*-fiyati-\d+|(gaming\.gen\.tr|pckolik\.com|trendyol\.com)\/[^?#]*[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i;

  // 1) JSON-LD Product
  var bul = function (d, derin) {
    if (!d || typeof d !== 'object' || derin > 6) return null;
    if (Array.isArray(d)) { for (var i = 0; i < d.length; i++) { var r = bul(d[i], derin + 1); if (r) return r; } return null; }
    var t = [].concat(d['@type'] || []).join(' ');
    if (/(^|\W)Product(Group)?$/i.test(t) || /Product(\s|$)/.test(t)) return d;
    return bul(d['@graph'], derin + 1) || bul(d.mainEntity, derin + 1) || null;
  };
  var urun = null;
  var ld = doc.querySelectorAll('script[type="application/ld+json"]');
  for (var i = 0; i < ld.length && !urun; i++) { try { urun = bul(JSON.parse(ld[i].textContent), 0); } catch (e) { /* bozuk blok */ } }
  if (urun) {
    out.urun = true;
    out.title = typeof urun.name === 'string' ? urun.name.replace(/\s+/g, ' ').trim() : '';
    var teklif = Array.isArray(urun.offers) ? urun.offers[0] : urun.offers;
    if (!teklif && Array.isArray(urun.hasVariant) && urun.hasVariant[0]) teklif = [].concat(urun.hasVariant[0].offers || [])[0];
    if (teklif && teklif.offers) teklif = [].concat(teklif.offers)[0];
    if (teklif) {
      var listeTuru = /ListPrice|StrikethroughPrice|SRP|MSRP/i;
      var ozel = [].concat(teklif.priceSpecification || []).filter(function (x) { return x && x.price != null; });
      var f = teklif.price != null ? teklif.price : teklif.lowPrice;
      if (f == null) { var sat = ozel.filter(function (x) { return !listeTuru.test(String(x.priceType || '')); })[0]; if (sat) f = sat.price; }
      out.price = f != null ? String(f) : '';
      out.currency = teklif.priceCurrency || '';
      // Yapılandırılmış veride liste (üstü çizili) fiyatı varsa eski fiyat odur
      var liste = ozel.filter(function (x) { return listeTuru.test(String(x.priceType || '')); })[0];
      if (liste) out.old = String(liste.price);
    }
    var g = Array.isArray(urun.image) ? urun.image[0] : urun.image;
    out.image = typeof g === 'string' ? g : (g && (g.url || g.contentUrl)) || '';
  }

  // 2) Mağazaya özel alanlar.
  // Fiyatlar yalnızca ürünün kendi fiyat kutusundan okunur: sayfadaki öneri, karşılaştırma ve "birlikte alınanlar"
  // ürünlerinin fiyatları (ör. başka bir ekran kartının üstü çizili fiyatı) eski fiyat diye alınmasın.
  // Eski fiyat, güncel fiyatın kendi kutusunda aranır; içinde başka bir ürünün fiyatı da olan büyük kutuya çıkılmaz
  var yakininda = function (el, secs, seviye, fiyatSec) {
    for (var p = el ? el.parentElement : null, k = 0; p && k < seviye; p = p.parentElement, k++) {
      if (fiyatSec && p.querySelectorAll(fiyatSec).length > 1) return null;
      for (var j = 0; j < secs.length; j++) { var e = p.querySelector(secs[j]); if (e && e !== el && txt(e)) return e; }
    }
    return null;
  };
  // Güncel fiyat öğesi bulunamadıysa: sayfada yalnızca bir tane eski fiyat öğesi varsa o (birden çoksa öneriler karışmış olabilir)
  var tekse = function (secs) {
    var hepsi = [];
    for (var j = 0; j < secs.length; j++) { try { hepsi = hepsi.concat([].slice.call(doc.querySelectorAll(secs[j]))); } catch (e) { /* geçersiz seçici */ } }
    hepsi = hepsi.filter(function (e) { return !!txt(e); });
    return hepsi.length === 1 ? hepsi[0] : null;
  };
  if (/amazon\./i.test(href)) {
    var at = q('#productTitle');
    if (at && txt(at)) { out.title = txt(at); out.urun = true; }
    var kutular = ['#corePriceDisplay_desktop_feature_div', '#corePrice_feature_div', '#corePrice_desktop', '#apex_desktop', '#apex_offerDisplay_desktop', '#corePriceDisplay_mobile_feature_div', '#apex_mobile_feature_div']
      .map(q).filter(Boolean);
    var kutuda = function (secs) {
      for (var k = 0; k < kutular.length; k++) for (var j = 0; j < secs.length; j++) { var e = kutular[k].querySelector(secs[j]); if (e && txt(e)) return e; }
      return null;
    };
    var ap = kutuda(['.priceToPay .a-offscreen', '.apexPriceToPay .a-offscreen', '.a-price[data-a-color="price"] .a-offscreen', '.a-price:not(.a-text-price) .a-offscreen'])
      || q('#priceblock_dealprice') || q('#priceblock_ourprice') || q('#price_inside_buybox') || q('#newBuyBoxPrice');
    if (ap && txt(ap)) out.price = txt(ap);
    var ao = kutuda(['.basisPrice .a-text-price .a-offscreen', '.a-price.a-text-price[data-a-strike="true"] .a-offscreen', '.basisPrice .a-offscreen'])
      || q('#listPrice') || q('#priceblock_listprice');
    out.old = ao && txt(ao) ? txt(ao) : '';
    var ai = q('#landingImage') || q('#imgBlkFront') || q('#imgTagWrapperId img');
    if (ai) out.image = ai.getAttribute('data-old-hires') || ai.getAttribute('src') || out.image;
    if (out.price && !out.currency) out.currency = 'TRY';
  } else if (/hepsiburada\./i.test(href)) {
    var ht = q('h1[data-test-id="title"]') || q('[data-test-id="title"]') || q('h1#product-name') || q('h1');
    if (!out.title && txt(ht)) out.title = txt(ht);
    var hp = q('[data-test-id="price-current-price"]') || q('[data-test-id="default-price"]') || q('#offering-price');
    if (!out.price && txt(hp)) out.price = txt(hp);
    var hbEski = ['[data-test-id="price-prev-price"]', '[data-test-id="prev-price"]', '#originalPrice'];
    var ho = hp ? yakininda(hp, hbEski, 4, '[data-test-id="price-current-price"], [data-test-id="default-price"]') : tekse(hbEski);
    if (txt(ho)) out.old = txt(ho);
  } else if (/n11\.com/i.test(href)) {
    var ni = q('.unf-p-img-box img') || q('.imgObj img') || q('#unf-p-id img') || q('.product-image img');
    if (ni && !out.image) out.image = imgSrc(ni);
    var nt = q('h1.proName') || q('h1');
    if (!out.title && txt(nt)) out.title = txt(nt);
    var np = q('.newPrice ins') || q('.unf-p-summary-price');
    if (!out.price && np) out.price = np.getAttribute('content') || txt(np);
    var n11Eski = ['.oldPrice del', '.unf-p-summary-old-price'];
    var no = np ? yakininda(np, n11Eski, 4, '.newPrice ins, .unf-p-summary-price') : tekse(n11Eski);
    if (txt(no)) out.old = txt(no);
  }

  // 3) Genel etiketler
  out.ogType = meta('og:type');
  if (!out.title) out.title = meta('og:title') || meta('twitter:title') || String(doc.title || '').replace(/\s+/g, ' ').trim();
  if (!out.price) {
    var ip = q('[itemprop="price"]');
    out.price = meta('product:price:amount') || meta('og:price:amount') || (ip ? (ip.getAttribute('content') || txt(ip)) : '');
  }
  if (!out.currency) out.currency = meta('product:price:currency') || meta('og:price:currency') || '';
  if (logoMu(out.image)) out.image = '';
  if (!out.image) out.image = imgSrc(q('img[itemprop="image"]') || q('meta[itemprop="image"]') || q('link[rel="image_src"]'));
  if (!out.image || logoMu(out.image)) {
    var og = meta('og:image') || meta('og:image:url') || meta('twitter:image') || '';
    out.image = logoMu(og) ? '' : og;
  }
  out.image = abs(out.image);
  if (logoMu(out.image)) out.image = '';
  if (!out.urun) out.urun = urunAdresi.test(href) || /product/i.test(out.ogType);
  if (!out.urun) {
    var govde = doc.body ? String(doc.body.innerText || doc.body.textContent || '').slice(0, 4000) : '';
    if (/captcha|robot check|automated access|are you a robot|access denied|erişim engellendi/i.test(govde + ' ' + (doc.title || ''))) out.blocked = true;
  }
  return out;
}
