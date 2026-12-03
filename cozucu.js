// Fırsat Stüdyosu · link çözücü (sürüm 4)
// Bu dosyayı Google Apps Script'teki tek satırlık kod indirip çalıştırır:
//   function doGet(e) { return eval(UrlFetchApp.fetch('<site>/cozucu.js').getContentText())(e, '<anahtar>'); }
// Kısa linkleri açar; mağaza sayfasından ürün adı, fiyat ve fotoğraf okur. Güncellemeler buradan kendiliğinden gelir.
(function (e, ANAHTAR) {
  var SURUM = 4;
  var UA = {
    masaustu: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    whatsapp: 'WhatsApp/2.24.6.77 A',
    facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    mobil: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    twitter: 'Twitterbot/1.0',
    telegram: 'TelegramBot (like TwitterBot)',
    slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)'
  };
  var TARAYICI = { masaustu: 1, mobil: 1 };

  function doGet(e) {
    var p = (e && e.parameter) || {};
    try {
      if (ANAHTAR && p.k !== ANAHTAR) return cikti({ ok: false, surum: SURUM, error: 'anahtar' });
      if (p.ping) return cikti({ ok: true, surum: SURUM });
      if (p.img) return cikti(gorsel(String(p.img)));
      var sira = String(p.sira || 'masaustu,googlebot,whatsapp,facebook,twitter,telegram').split(',');
      return cikti(coz(String(p.url || ''), sira, p.page !== '0'));
    } catch (err) {
      return cikti({ ok: false, surum: SURUM, error: String((err && err.message) || err).slice(0, 300) });
    }
  }

  function cikti(o) {
    return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  }

  function basliklar(ad) {
    var h = { 'User-Agent': UA[ad] || ad, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8', 'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7' };
    if (TARAYICI[ad]) {
      h['Upgrade-Insecure-Requests'] = '1';
      h['Sec-Fetch-Dest'] = 'document'; h['Sec-Fetch-Mode'] = 'navigate'; h['Sec-Fetch-Site'] = 'none'; h['Sec-Fetch-User'] = '?1';
      h['sec-ch-ua'] = '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"';
      h['sec-ch-ua-mobile'] = ad === 'mobil' ? '?1' : '?0';
      h['sec-ch-ua-platform'] = ad === 'mobil' ? '"Android"' : '"Windows"';
    }
    return h;
  }
  // Engel sayfasını tanımak için: sunucu adı ve sayfa başlığı
  function teshis(res, govde) {
    var sv = basliktan(res, 'server') || '';
    if (basliktan(res, 'cf-ray')) sv = 'cloudflare';
    else if (/akamai/i.test(sv) || basliktan(res, 'x-akamai-transformed') || /Reference&#32;#|errors\.edgesuite/i.test(govde)) sv = 'akamai';
    var t = (govde.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || govde.replace(/<[^>]+>/g, ' ');
    return { sv: String(sv).slice(0, 24), t: cevir(t).replace(/\s+/g, ' ').trim().slice(0, 50) };
  }

  function basliktan(res, ad) {
    var h = res.getAllHeaders();
    for (var k in h) if (k.toLowerCase() === ad) return Array.isArray(h[k]) ? String(h[k][0]) : String(h[k]);
    return '';
  }

  function tamAdres(yer, taban) {
    yer = String(yer).trim();
    if (/^https?:\/\//i.test(yer)) return yer;
    var m = taban.match(/^(https?:)\/\/([^\/?#]+)([^?#]*)/i);
    if (!m) return yer;
    if (yer.indexOf('//') === 0) return m[1] + yer;
    if (yer.charAt(0) === '/') return m[1] + '//' + m[2] + yer;
    return m[1] + '//' + m[2] + (m[3] || '/').replace(/[^\/]*$/, '') + yer;
  }

  // Ürün sayfası adresi mi?
  function urunMu(u) {
    return /hepsiburada\.com\/[^?#]*-pm?-[a-z0-9]{6,}/i.test(u)
      || /amazon\.[a-z.]+\/(?:[^?#]*\/)?(?:dp|gp\/product)\/[a-z0-9]{10}/i.test(u)
      || /n11\.com\/urun\//i.test(u)
      || /incehesap\.com\/[^?#]*-fiyati-\d+/i.test(u)
      || /(gaming\.gen\.tr|pckolik\.com|trendyol\.com)\/[^?#]*[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i.test(u);
  }

  // Yönlendirme hedefi: uygulama şemalarında (intent://, hepsiburada://) tarayıcı yedek adresini al; uygulama mağazalarına gitme
  function hedefAdres(yer, taban) {
    yer = cevir(String(yer).trim());
    if (/^intent:/i.test(yer)) {
      var f = yer.match(/S\.browser_fallback_url=([^;]+)/i);
      return f ? decodeURIComponent(f[1]) : '';
    }
    if (/^[a-z][a-z0-9+.\-]*:/i.test(yer) && !/^https?:/i.test(yer)) return '';
    var u = tamAdres(yer, taban);
    if (/(play\.google\.com|apps\.apple\.com|itunes\.apple\.com|appgallery\.)/i.test(u)) return '';
    return u;
  }

  // Ara sayfa içindeki ürün linkleri (JSON içinde kaçışlı olanlar ve url=https%3A… biçimleri dahil)
  function linkleriBul(html) {
    var t = html.replace(/\\u002[fF]/g, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&');
    var out = [];
    var ham = t.match(/https?:\/\/[^\s"'<>\\]+/g) || [];
    for (var i = 0; i < ham.length && out.length < 5; i++) {
      var u = ham[i].replace(/[),.;]+$/, '');
      if (urunMu(u) && out.indexOf(u) < 0) out.push(u);
    }
    var kod = t.match(/https?%3A%2F%2F[^\s"'<>&]+/gi) || [];
    for (var j = 0; j < kod.length && out.length < 5; j++) {
      try { var d = decodeURIComponent(kod[j]); if (urunMu(d) && out.indexOf(d) < 0) out.push(d); } catch (e) {}
    }
    return out;
  }

  function zincir(url, ua, bitis) {
    var iz = [], kod = 0, html = '';
    for (var i = 0; i < 8 && Date.now() < bitis; i++) {
      var res;
      try { res = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true, headers: basliklar(ua) }); }
      catch (e) { iz.push({ u: url, s: 0, hata: String((e && e.message) || e).slice(0, 80) }); kod = 0; break; }
      kod = res.getResponseCode();
      var adim = { u: url, s: kod };
      if (kod >= 400) { var tt = teshis(res, String(res.getContentText() || '').slice(0, 4000)); adim.sv = tt.sv; adim.t = tt.t; }
      iz.push(adim);
      var yer = kod >= 300 && kod < 400 ? basliktan(res, 'location') : '';
      if (yer) {
        var sonraki = hedefAdres(yer, url);
        if (!sonraki) { iz.push({ u: String(yer).slice(0, 120), s: 0, hata: 'uygulamaya yönlendiriyor' }); break; }
        url = sonraki;
        continue;
      }
      html = kod === 200 ? res.getContentText() : '';
      if (html && !urunMu(url) && html.length < 300000) {
        var m = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*?url=([^"'>]+)/i)
          || html.match(/(?:window\.|document\.|top\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i)
          || html.match(/location\.(?:replace|assign)\(\s*["']([^"']+)["']/i);
        var s2 = m ? hedefAdres(m[1], url) : '';
        if (s2 && s2 !== url) { url = s2; html = ''; continue; }
      }
      break;
    }
    return { url: url, status: kod, html: html, iz: iz };
  }

  function coz(url, sira, sayfa) {
    if (!/^https?:\/\//i.test(url)) return { ok: false, surum: SURUM, error: 'link' };
    var bitis = Date.now() + 14000;
    var o = { ok: true, surum: SURUM, url: url, status: 0, denemeler: [] };
    var hedef = url, engel = false;
    for (var i = 0; i < sira.length && Date.now() < bitis; i++) {
      var ad = sira[i];
      var r = zincir(hedef, ad, bitis);
      var linkler = r.html && !urunMu(r.url) ? linkleriBul(r.html) : [];
      if (linkler.length && Date.now() < bitis) {
        var r2 = zincir(linkler[0], ad, bitis);
        r2.iz = r.iz.concat(r2.iz);
        r = r2;
      }
      var b = r.html && sayfa ? oku(r.html, r.url) : {};
      var gecerli = b.urun || urunMu(r.url) || /product/i.test(b.ogType || '');
      o.denemeler.push({ ua: ad, url: r.url, status: r.status, ad: !!(gecerli && b.title && !b.blocked), fiyat: !!(gecerli && b.price), iz: r.iz });
      if (urunMu(r.url)) { hedef = r.url; o.url = r.url; o.status = r.status; }
      else if (!urunMu(o.url)) { o.url = r.url; o.status = r.status; }
      if (b.blocked) { engel = true; continue; }
      if (gecerli) {
        o.urun = true;
        for (var k in b) if (b[k] && !o[k] && k !== 'urun') o[k] = b[k];
      }
      if (o.title && (o.price || !sayfa) && o.image) break;
    }
    if (!o.title && engel) o.blocked = true;
    return o;
  }

  function oku(html, url) {
    var o = {}, meta = {};
    var etiketler = html.match(/<meta\s[^>]*>/gi) || [];
    for (var i = 0; i < etiketler.length; i++) {
      var ad = (etiketler[i].match(/(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1];
      var deger = (etiketler[i].match(/content\s*=\s*["']([^"']*)["']/i) || [])[1];
      if (ad && deger != null && !(ad.toLowerCase() in meta)) meta[ad.toLowerCase()] = cevir(deger);
    }
    var bloklar = html.match(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || [];
    var urun = null;
    for (var j = 0; j < bloklar.length && !urun; j++) {
      try { urun = urunBul(JSON.parse(bloklar[j].replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim())); } catch (e) {}
    }
    if (urun) {
      o.urun = true;
      o.title = metin(urun.name);
      var teklif = Array.isArray(urun.offers) ? urun.offers[0] : urun.offers;
      if (teklif && teklif.offers) teklif = Array.isArray(teklif.offers) ? teklif.offers[0] : teklif.offers;
      if (teklif) {
        var listeTuru = /ListPrice|StrikethroughPrice|SRP|MSRP/i;
        var ozel = [].concat(teklif.priceSpecification || []).filter(function (x) { return x && x.price != null; });
        var fiyat = teklif.price != null ? teklif.price : teklif.lowPrice;
        if (fiyat == null) { var sat = ozel.filter(function (x) { return !listeTuru.test(String(x.priceType || '')); })[0]; if (sat) fiyat = sat.price; }
        o.price = fiyat != null ? String(fiyat) : '';
        o.currency = teklif.priceCurrency || '';
        var liste = ozel.filter(function (x) { return listeTuru.test(String(x.priceType || '')); })[0];
        if (liste) o.old = String(liste.price);
      }
      var g = Array.isArray(urun.image) ? urun.image[0] : urun.image;
      o.image = typeof g === 'string' ? g : (g && (g.url || g.contentUrl)) || '';
      o.brand = typeof urun.brand === 'string' ? urun.brand : (urun.brand && urun.brand.name) || '';
    }
    o.ogType = meta['og:type'] || '';
    if (!o.title) o.title = meta['og:title'] || meta['twitter:title'] || cevir(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim());
    if (!o.price) o.price = meta['product:price:amount'] || meta['og:price:amount'] || '';
    if (!o.currency) o.currency = meta['product:price:currency'] || meta['og:price:currency'] || '';
    if (!o.image) o.image = meta['og:image'] || meta['og:image:url'] || meta['twitter:image'] || '';
    var kan = html.match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
    o.canonical = (kan && (kan[0].match(/href=["']([^"']+)["']/i) || [])[1]) || meta['og:url'] || '';
    if (/amazon\./i.test(url)) {
      var at = html.match(/id=["']productTitle["'][^>]*>([\s\S]*?)<\/span>/i);
      if (at) { o.title = cevir(at[1].replace(/\s+/g, ' ').trim()); o.urun = true; }
      // Fiyatlar yalnızca ürünün kendi fiyat kutusundan: sayfadaki öneri ve karşılaştırma ürünlerinin fiyatları karışmasın
      var kutu = '';
      var kutuAdlari = ['corePriceDisplay_desktop_feature_div', 'corePrice_feature_div', 'corePrice_desktop', 'apex_desktop', 'apex_offerDisplay_desktop'];
      for (var ki = 0; ki < kutuAdlari.length && !kutu; ki++) kutu = kutuKes(html, kutuAdlari[ki]);
      if (kutu) {
        var ap = kutu.match(/class=["'][^"']*\b(?:priceToPay|apexPriceToPay)\b[\s\S]{0,300}?<span class=["']a-offscreen["']>([^<]+)</i)
          || kutu.match(/class=["']a-price(?![^"']*a-text-price)[^"']*["'][^>]*>\s*<span class=["']a-offscreen["']>([^<]+)</i);
        if (ap && !o.price) o.price = ap[1];
        var eski = kutu.match(/data-a-strike=["']true["'][^>]*>\s*<span class=["']a-offscreen["']>([^<]+)</i)
          || kutu.match(/class=["'][^"']*\bbasisPrice\b[\s\S]{0,400}?<span class=["']a-offscreen["']>([^<]+)</i);
        o.old = eski ? eski[1] : '';
      }
      var ai = html.match(/data-old-hires=["'](https:[^"']+)["']/i) || html.match(/"hiRes":"(https:[^"]+)"/);
      if (ai) o.image = ai[1];
    }
    if (!o.urun && /captcha|robot check|automated access|are you a robot|access denied/i.test(html.slice(0, 60000))) o.blocked = true;
    if (o.image) o.image = tamAdres(cevir(o.image), url);
    if (/logo|favicon|sprite|placeholder|default[-_.]|no[-_]?image|og[-_]?image|share[-_]?image|social|apple-touch|icon[-_.]|\/static\/(img|images|assets)\//i.test(o.image || '')) o.image = '';
    return o;
  }

  // id'si verilen öğenin HTML'i, kapanış etiketine kadar (iç içe aynı etiketler sayılarak); bulunamazsa ''
  function kutuKes(html, id) {
    var m = new RegExp('<([a-z][a-z0-9]*)\\b[^>]*\\bid=["\']' + id + '["\']', 'i').exec(html);
    if (!m) return '';
    var etiket = m[1].toLowerCase(), bas = m.index, derin = 0, re = new RegExp('<(/?)' + etiket + '\\b[^>]*>', 'gi'), t;
    re.lastIndex = bas;
    while ((t = re.exec(html))) {
      if (t[1]) { derin--; if (derin === 0) return html.slice(bas, re.lastIndex); }
      else if (!/\/>$/.test(t[0])) derin++;
      if (re.lastIndex - bas > 80000) break;
    }
    return html.slice(bas, bas + 4000);
  }

  function urunBul(d) {
    if (!d || typeof d !== 'object') return null;
    if (Array.isArray(d)) { for (var i = 0; i < d.length; i++) { var r = urunBul(d[i]); if (r) return r; } return null; }
    var t = [].concat(d['@type'] || []).join(' ');
    if (/(^|\W)Product(Group)?$/i.test(t) || /Product(\s|$)/.test(t)) return d;
    if (d['@graph']) return urunBul(d['@graph']);
    if (d.mainEntity) return urunBul(d.mainEntity);
    return null;
  }

  function metin(v) { return typeof v === 'string' ? cevir(v).replace(/\s+/g, ' ').trim() : ''; }

  function cevir(s) {
    return String(s).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
      .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); })
      .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); });
  }

  function gorsel(u) {
    if (!/^https:\/\//i.test(u)) return { ok: false, surum: SURUM, error: 'link' };
    var res = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': UA.masaustu, 'Accept': 'image/webp,image/jpeg,image/png,image/*;q=0.8' } });
    var tur = basliktan(res, 'content-type').split(';')[0].trim();
    if (res.getResponseCode() !== 200 || !/^image\//i.test(tur)) return { ok: false, surum: SURUM, error: 'gorsel' };
    var bayt = res.getContent();
    if (bayt.length > 4000000) return { ok: false, surum: SURUM, error: 'buyuk' };
    return { ok: true, surum: SURUM, mime: tur, b64: Utilities.base64Encode(bayt) };
  }

  return doGet(e);
})
