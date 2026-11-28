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
// Apps Script'e yapıştırılacak tek satır: tam kodu bu siteden indirip çalıştırır. Tek satır olduğu için telefonda
// yapıştırırken bozulmaz; çözücü güncellenince Apps Script'te bir şey değiştirmek gerekmez.
export const CODE_URL = new URL('../cozucu.js', import.meta.url).href;
export const scriptCode = (key) => `function doGet(e) { return eval(UrlFetchApp.fetch('${CODE_URL}').getContentText())(e, '${key || ''}'); }`;
