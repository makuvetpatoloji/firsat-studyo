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
export const EXT_LATEST = '1.4.0';
// Gemini web üzerinden arka planda görsel üretimi 1.2.0 ile geldi
export const extCanGemini = () => hasExtension() && extAtLeast('1.2.0');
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

// ---------- Gemini web (kullanıcının kendi Gemini hesabı): eklenti ayrı bir sekmede görseli üretir.
// İş başlatılır, ilerleme ve sonuç olay olarak gelir: { olay: 'gemini-ilerleme' | 'gemini-sonuc' | 'gemini-hata', id, ... }
const olayDinleyicileri = new Set();
window.addEventListener('message', (ev) => {
  const d = ev.data;
  if (ev.source !== window || !d || d.kaynak !== 'firsat-eklenti' || !d.olay) return;
  for (const fn of olayDinleyicileri) { try { fn(d); } catch (e) { console.warn(e); } }
});
export function onExtEvent(fn) { olayDinleyicileri.add(fn); return () => olayDinleyicileri.delete(fn); }
// sohbet: { url, ad } — görsellerin yazıldığı tek Gemini sohbeti (uygulamada saklanır, eklenti yeniden kurulsa da kalır)
export async function extGeminiStart({ id, prompt, files, sohbet }) {
  const gorseller = [];
  for (const f of files) gorseller.push({ b64: await blobToBase64(f), mime: f.type || 'image/jpeg', ad: f.name });
  return extRequest('gemini-olustur', '', { timeout: 20000, veri: { id, prompt, gorseller, sohbet: sohbet || null } });
}
// Eklentinin hatırladığı sohbeti unutturur: sonraki görsel yeni (adlı) bir sohbette oluşur
export const extGeminiChatReset = () => extRequest('gemini-sohbet-sifirla', '', { timeout: 6000 }).catch(() => {});
export const GEMINI_CHAT_TITLE = 'Tekno Yaşam Ürün Görselleri';
export const isGeminiChatUrl = (u) => /^https:\/\/gemini\.google\.com\/(u\/\d+\/)?app\/[A-Za-z0-9_-]{6,}(\?[^\s]*)?$/.test(String(u || ''));
export const extGeminiCancel = (id) => extRequest('gemini-iptal', '', { timeout: 6000, veri: { id } }).catch(() => {});
export async function extGeminiResult(id) {
  const r = await extRequest('gemini-sonuc-al', '', { timeout: 8000, veri: { id } });
  return r && r.b64 ? b64ToBlob(r.b64, r.mime || 'image/png') : null;
}
export const extGeminiAck = (id) => extRequest('gemini-alindi', '', { timeout: 6000, veri: { id } }).catch(() => {});
export const b64Blob = (b64, mime) => b64ToBlob(b64, mime || 'image/png');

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
