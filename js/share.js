// Paylaşım, pano ve indirme yardımcıları

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

// Görseli panoya PNG olarak kopyalar (masaüstünde WhatsApp Web'e yapıştırmak için)
export async function copyImage(pngBlobOrPromise) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false;
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlobOrPromise })]);
  return true;
}

export function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

export const canShareFiles = () => {
  try {
    const f = new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' });
    return !!navigator.canShare?.({ files: [f] });
  } catch { return false; }
};

// Dosya + metin paylaşır. true: paylaşım menüsü açıldı, false: bu cihazda yok
export async function shareFiles({ files = [], text = '' }) {
  if (!navigator.share) return false;
  const data = {};
  if (files.length) data.files = files;
  if (text) data.text = text;
  if (navigator.canShare && !navigator.canShare(data)) {
    if (files.length && navigator.canShare({ files })) { await navigator.share({ files }); return true; }
    if (!files.length && text) { await navigator.share({ text }); return true; }
    return false;
  }
  await navigator.share(data);
  return true;
}
