// Görsel yardımcıları: küçültme, base64, ImageBitmap önbelleği, küçük resim

const bitmaps = new WeakMap();

export async function bitmapOf(blob) {
  if (!blob) return null;
  if (bitmaps.has(blob)) return bitmaps.get(blob);
  const p = createImageBitmap(blob).catch(async () => {
    // Bazı tarayıcılar bazı türleri createImageBitmap ile açamaz: <img> ile dene
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      im.decoding = 'async';
      im.src = url;
      await im.decode();
      return await createImageBitmap(im);
    } finally { URL.revokeObjectURL(url); }
  });
  bitmaps.set(blob, p);
  return p;
}

function canvasOf(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function toBlob(c, type, quality) {
  if (c.convertToBlob) return c.convertToBlob({ type, quality });
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Görsel kaydedilemedi'))), type, quality));
}

// Büyük fotoğrafları küçültür; logolar için şeffaflığı korur
export async function normalizeImage(blob, { max = 1600, type = 'image/jpeg', quality = 0.9, keepAlpha = false } = {}) {
  const bmp = await bitmapOf(blob);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const outType = keepAlpha ? 'image/png' : type;
  if (scale === 1 && blob.size < 1_500_000 && (blob.type === outType || (keepAlpha && /png|webp/.test(blob.type)))) return blob;
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const c = canvasOf(w, h);
  const ctx = c.getContext('2d');
  if (!keepAlpha) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  return toBlob(c, outType, quality);
}

export async function makeThumb(blob, size = 240) {
  try { return await normalizeImage(blob, { max: size, type: 'image/jpeg', quality: 0.8 }); } catch { return blob; }
}

export function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
export function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
export function b64ToBlob(b64, mime = 'image/png') {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}
export function dataURLToBlob(d) {
  if (!d || typeof d !== 'string' || !d.startsWith('data:')) return null;
  const [head, b64] = d.split(',');
  const mime = (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
  return b64ToBlob(b64, mime);
}

export const isImageFile = (f) => !!f && (String(f.type || '').startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(f.name || ''));
