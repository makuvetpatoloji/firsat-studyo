// İsteğe bağlı link çözücü: kısa linkleri açar, mağaza sayfasından ürün adı, fiyat ve fotoğraf okur.
// Tarayıcı başka sitelerin sayfasını okuyamaz (CORS); bu yüzden okumayı kullanıcının kendi Google hesabında
// ücretsiz çalışan küçük bir Google Apps Script web uygulaması yapar. Uygulama yalnızca onun adresini bilir.
import { b64ToBlob } from './img.js';

export class ResolverError extends Error {
  constructor(code, message) { super(message); this.name = 'ResolverError'; this.code = code; }
}

export const isResolverUrl = (u) => /^https:\/\/script\.google(usercontent)?\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec(\?.*)?$/i.test(String(u || '').trim());

export function newKey() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// Adrese anahtarı ekler (yoksa); adres + anahtar tek satırda saklanır, cihazlar arasında kopyalanması kolay olsun
export function withKey(url, key) {
  try {
    const u = new URL(String(url).trim());
    if (key && !u.searchParams.get('k')) u.searchParams.set('k', key);
    return u.toString();
  } catch { return String(url || '').trim(); }
}

async function call(base, params, { signal, timeout = 12000 } = {}) {
  let u;
  try { u = new URL(base); } catch { throw new ResolverError('adres', 'Link çözücü adresi geçersiz.'); }
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
  try {
    let res;
    try {
      res = await fetch(u, { signal: ctrl.signal, credentials: 'omit', cache: 'no-store', redirect: 'follow' });
    } catch {
      if (signal?.aborted) throw new ResolverError('cancelled', 'İptal edildi.');
      if (timedOut) throw new ResolverError('timeout', 'Link çözücü zamanında yanıt vermedi.');
      throw new ResolverError('network', 'Link çözücüye ulaşılamadı. Adresi ve dağıtımda Erişim: "Herkes" seçildiğini kontrol et.');
    }
    const txt = await res.text();
    let j;
    try { j = JSON.parse(txt); } catch { throw new ResolverError('access', 'Link çözücü yanıt vermedi: dağıtımda "Erişimi olanlar: Herkes" seçilmeli.'); }
    if (!j || !j.ok) {
      if (j?.error === 'anahtar') throw new ResolverError('key', 'Link çözücünün anahtarı uyuşmuyor: Ayarlar\'daki adresi kurulum linkiyle yeniden ekle.');
      throw new ResolverError('fail', `Link çözücü okuyamadı (${j?.error || res.status}).`);
    }
    return j;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// { url: son adres, hops, status, title, price, old, currency, image, canonical, brand, blocked }
export const resolveLink = (base, url, opts) => call(base, { url }, opts);
export async function fetchImageVia(base, img, opts) {
  const j = await call(base, { img }, { timeout: 15000, ...opts });
  return b64ToBlob(j.b64, j.mime || 'image/jpeg');
}
export const pingResolver = (base, opts) => call(base, { ping: '1' }, { timeout: 20000, ...opts });

export const SCRIPT_VERSION = 2;
export const scriptCode = (key) => SCRIPT.replace('__ANAHTAR__', key || '');

// Google Apps Script kodu (Kod.gs). Kurulum: script.new → yapıştır → Dağıt → Yeni dağıtım → Web uygulaması,
// "Yürütme: Ben", "Erişimi olanlar: Herkes" → Dağıt → izin ver → web uygulaması adresini kopyala.
const SCRIPT = String.raw`// Fırsat Stüdyosu · link çözücü (Google Apps Script) · sürüm 2
// Kısa linkleri açar; mağaza sayfasından ürün adı, fiyat ve fotoğraf okur. Senin Google hesabında ücretsiz çalışır.
// İlk kurulum: Dağıt → Yeni dağıtım → Web uygulaması · Yürütme: Ben · Erişimi olanlar: Herkes → Dağıt → adresi uygulamaya yapıştır.
// Güncelleme: bu kodu eskisinin yerine yapıştır → Kaydet → Dağıt → Dağıtımları yönet → kalem → Sürüm: Yeni sürüm → Dağıt (adres değişmez).
var ANAHTAR = '__ANAHTAR__';
var SURUM = 2;
var UA = {
  masaustu: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  whatsapp: 'WhatsApp/2.24.6.77 A',
  facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  mobil: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (ANAHTAR && p.k !== ANAHTAR) return cikti({ ok: false, surum: SURUM, error: 'anahtar' });
    if (p.ping) return cikti({ ok: true, surum: SURUM });
    if (p.img) return cikti(gorsel(String(p.img)));
    var sira = String(p.sira || 'masaustu,whatsapp,facebook').split(',');
    return cikti(coz(String(p.url || ''), sira, p.page !== '0'));
  } catch (err) {
    return cikti({ ok: false, surum: SURUM, error: String((err && err.message) || err).slice(0, 300) });
  }
}

function cikti(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function basliklar(ua) {
  return { 'User-Agent': ua, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.5' };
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
    iz.push({ u: url, s: kod });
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
    var r = zincir(hedef, UA[ad] || ad, bitis);
    var linkler = r.html && !urunMu(r.url) ? linkleriBul(r.html) : [];
    if (linkler.length && Date.now() < bitis) {
      var r2 = zincir(linkler[0], UA[ad] || ad, bitis);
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
      var fiyat = teklif.price != null ? teklif.price : teklif.lowPrice;
      if (fiyat == null && teklif.priceSpecification) fiyat = [].concat(teklif.priceSpecification)[0].price;
      o.price = fiyat != null ? String(fiyat) : '';
      o.currency = teklif.priceCurrency || '';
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
    var ap = html.match(/class=["'][^"']*\ba-price\b[^"']*["'][^>]*>\s*<span class=["']a-offscreen["']>([^<]+)</i);
    if (ap && !o.price) o.price = ap[1];
    var eski = html.match(/a-text-price[^"']*["'][^>]*>\s*<span class=["']a-offscreen["']>([^<]+)</i);
    if (eski) o.old = eski[1];
    var ai = html.match(/data-old-hires=["'](https:[^"']+)["']/i) || html.match(/"hiRes":"(https:[^"]+)"/);
    if (ai) o.image = ai[1];
  }
  if (!o.urun && /captcha|robot check|automated access|are you a robot|access denied/i.test(html.slice(0, 60000))) o.blocked = true;
  if (o.image) o.image = tamAdres(cevir(o.image), url);
  return o;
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
`;
