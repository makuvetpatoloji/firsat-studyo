// Yerel link okuyucular: linki kullanıcının kendi cihazında, gerçek bir tarayıcı gibi açar.
// PC: "Fırsat Stüdyosu Okuyucu" Chrome eklentisi bu sayfaya bir köprü ekler (html[data-firsat-okuyucu]).
// Android: "Fırsat Okuyucu" uygulaması linki telefonda okur ve bu sayfayı #oku=… ile açar (bkz. readPayload).
import { b64ToBlob, blobToBase64 } from './img.js';

export class ReaderError extends Error {
  constructor(code, message) { super(message); this.name = 'ReaderError'; this.code = code; }
}

export const extVersion = () => document.documentElement.dataset.firsatOkuyucu || '';
export const hasExtension = () => !!extVersion();
// İndirme sayfasındaki zip'in sürümü
export const EXT_LATEST = '1.1.0';
export function extAtLeast(min) {
  const a = extVersion().split('.').map((n) => parseInt(n, 10) || 0);
  const b = min.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); }
  return true;
}

let seq = 0;
function extRequest(type, url, { signal, timeout = 30000, veri } = {}) {
  return new Promise((resolve, reject) => {
    if (!hasExtension()) { reject(new ReaderError('none', 'Okuyucu eklentisi kurulu değil.')); return; }
    const id = `fs-${Date.now()}-${++seq}`;
    let timer = 0;
    const done = () => { clearTimeout(timer); window.removeEventListener('message', onMsg); signal?.removeEventListener('abort', onAbort); };
    const onMsg = (ev) => {
      const d = ev.data;
      if (ev.source !== window || !d || d.kaynak !== 'firsat-eklenti' || d.id !== id) return;
      done();
      if (d.hata) reject(new ReaderError('fail', `Okuyucu eklentisi: ${d.hata}`));
      else resolve(d.sonuc);
    };
    const onAbort = () => { done(); reject(new ReaderError('cancelled', 'İptal edildi.')); };
    window.addEventListener('message', onMsg);
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => { done(); reject(new ReaderError('timeout', 'Okuyucu eklentisi zamanında yanıt vermedi.')); }, timeout);
    window.postMessage({ kaynak: 'firsat-studyo', id, type, url, veri }, location.origin);
  });
}

// Çözücüyle aynı biçimde döner: { url, status, title, price, old, currency, image, urun, blocked, denemeler }
export const extRead = (url, opts) => extRequest('oku', url, { timeout: 35000, ...opts });
export async function extImage(url, opts) {
  const r = await extRequest('gorsel', url, { timeout: 20000, ...opts });
  return b64ToBlob(r.b64, r.mime || 'image/jpeg');
}

// Hazır gönderiyi WhatsApp Web'e taşır: eklenti WhatsApp sekmesini öne getirir (yoksa açar),
// görseli ve metni açık sohbete yerleştirir. Göndermez. Döner: { sekme: 'acik' | 'yeni' }
export async function extWhatsApp({ blob, text, name }, opts) {
  const b64 = await blobToBase64(blob);
  return extRequest('wa-gonder', '', { timeout: 15000, ...opts, veri: { id: `wa-${Date.now()}`, text, b64, mime: blob.type || 'image/jpeg', ad: name } });
}

// Android uygulamasının gönderdiği #oku=<base64url(JSON)> yükü
export function readPayload(hash) {
  const m = /(?:^#|&)oku=([^&]+)/.exec(hash || '');
  if (!m) return null;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const d = JSON.parse(new TextDecoder().decode(bytes));
    return d && typeof d === 'object' ? d : null;
  } catch {
    return null;
  }
}
