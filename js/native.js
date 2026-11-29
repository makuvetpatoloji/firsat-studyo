// Yerel link okuyucular: linki kullanıcının kendi cihazında, gerçek bir tarayıcı gibi açar.
// PC: "Fırsat Stüdyosu Okuyucu" Chrome eklentisi bu sayfaya bir köprü ekler (html[data-firsat-okuyucu]).
// Android: "Fırsat Okuyucu" uygulaması linki telefonda okur ve bu sayfayı #oku=… ile açar (bkz. readPayload).
import { b64ToBlob } from './img.js';

export class ReaderError extends Error {
  constructor(code, message) { super(message); this.name = 'ReaderError'; this.code = code; }
}

export const extVersion = () => document.documentElement.dataset.firsatOkuyucu || '';
export const hasExtension = () => !!extVersion();

let seq = 0;
function extRequest(type, url, { signal, timeout = 30000 } = {}) {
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
    window.postMessage({ kaynak: 'firsat-studyo', id, type, url }, location.origin);
  });
}

// Çözücüyle aynı biçimde döner: { url, status, title, price, old, currency, image, urun, blocked, denemeler }
export const extRead = (url, opts) => extRequest('oku', url, { timeout: 35000, ...opts });
export async function extImage(url, opts) {
  const r = await extRequest('gorsel', url, { timeout: 20000, ...opts });
  return b64ToBlob(r.b64, r.mime || 'image/jpeg');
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
