// Fırsat Stüdyosu Okuyucu: linki kullanıcının kendi tarayıcısıyla açar (çerezler, gerçek tarayıcı kimliği)
const SURUM = chrome.runtime.getManifest().version;
const URUN = /hepsiburada\.com\/[^?#]*-pm?-[a-z0-9]{6,}|amazon\.[a-z.]+\/(?:[^?#]*\/)?(?:dp|gp\/product)\/[a-z0-9]{10}|n11\.com\/urun\/|incehesap\.com\/[^?#]*-fiyati-\d+|(gaming\.gen\.tr|pckolik\.com|trendyol\.com)\/[^?#]*[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i;
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const iyi = (b) => !!(b && b.urun && b.title && !b.blocked);

const WA = 'https://web.whatsapp.com/';
const waSayfasi = (sender) => /^https:\/\/web\.whatsapp\.com\//.test(sender.url || (sender.tab && sender.tab.url) || '');

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!sender.tab || !msg || typeof msg !== 'object' || msg.hedef) return;
  (async () => {
    try {
      // WhatsApp Web sekmesi yalnızca kendi bekleyen gönderisini alıp kapatabilir
      if (waSayfasi(sender)) {
        if (msg.type === 'wa-al') send({ sonuc: await waOku() });
        else if (msg.type === 'wa-bitti') { await waTemizle(msg.id); send({ sonuc: true }); }
        else send({ hata: 'Bilinmeyen istek' });
        return;
      }
      if (msg.type === 'wa-gonder') send({ sonuc: await waGonder(msg.veri || {}) });
      else if (msg.type === 'oku') send({ sonuc: await linkOku(String(msg.url || '')) });
      else if (msg.type === 'gorsel') send({ sonuc: await gorselGetir(String(msg.url || '')) });
      else if (msg.type === 'surum') send({ sonuc: { surum: SURUM } });
      else send({ hata: 'Bilinmeyen istek' });
    } catch (e) {
      send({ hata: String((e && e.message) || e) });
    }
  })();
  return true;
});

async function linkOku(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('Geçersiz link');
  const t0 = Date.now();
  const denemeler = [];
  let sonuc = null;
  // 1) Hızlı yol: sayfayı tarayıcının kendisiyle indir
  try {
    const r = await getir(url, 12000);
    const b = r.html ? await ayristir(r.html, r.url) : { url: r.url };
    sonuc = { ...b, url: r.url, status: r.status };
    denemeler.push({ ua: 'tarayıcı', url: r.url, status: r.status, ad: iyi(b), fiyat: iyi(b) && !!b.price, iz: [{ u: url, s: r.status }] });
    if (iyi(b)) return { ok: true, surum: SURUM, ...sonuc, denemeler, sure: Date.now() - t0 };
  } catch (e) {
    denemeler.push({ ua: 'tarayıcı', url, status: 0, ad: false, fiyat: false, iz: [{ u: url, s: 0, hata: String((e && e.message) || e).slice(0, 80) }] });
  }
  // 2) Sayfayı arka planda gerçekten aç: JavaScript ile yönlendiren ve bot koruması olan sayfalar için
  const hedef = sonuc && URUN.test(sonuc.url || '') ? sonuc.url : url;
  const t = await sekmedeOku(hedef, 20000);
  denemeler.push({ ua: 'sekme', url: t.url || hedef, status: t.title ? 200 : 0, ad: iyi(t), fiyat: iyi(t) && !!t.price, iz: [{ u: t.url || hedef, s: t.title ? 200 : 0, hata: t.hata }] });
  const birlesik = iyi(t) || !sonuc ? { ...(sonuc || {}), ...t } : sonuc;
  return { ok: true, surum: SURUM, ...birlesik, url: t.url || (sonuc && sonuc.url) || url, status: iyi(t) ? 200 : (sonuc ? sonuc.status : 0), denemeler, sure: Date.now() - t0 };
}

async function getir(url, timeout) {
  const ctrl = new AbortController();
  const zaman = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { credentials: 'include', redirect: 'follow', cache: 'no-store', signal: ctrl.signal });
    const tur = res.headers.get('content-type') || '';
    const html = res.ok && /html|xml|text\/plain/i.test(tur) ? (await res.text()).slice(0, 4000000) : '';
    return { url: res.url || url, status: res.status, html };
  } finally {
    clearTimeout(zaman);
  }
}

let acilis = null;
async function ayristir(html, url) {
  if (!(await chrome.offscreen.hasDocument())) {
    acilis = acilis || chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['DOM_PARSER'], justification: 'Ürün sayfasındaki adı ve fiyatı okumak için' }).finally(() => { acilis = null; });
    await acilis;
  }
  const c = await chrome.runtime.sendMessage({ hedef: 'offscreen', html, url });
  if (!c || c.hata) throw new Error((c && c.hata) || 'Sayfa ayrıştırılamadı');
  return c.sonuc;
}

async function sekmedeOku(url, timeout) {
  let tab = null, pencere = null;
  try {
    try { tab = await chrome.tabs.create({ url, active: false }); } catch (e) { tab = null; }
    if (!tab) {
      pencere = await chrome.windows.create({ url, focused: false, state: 'minimized' });
      tab = pencere.tabs[0];
    }
    const bitis = Date.now() + timeout;
    let enIyi = { url, hata: 'zaman aşımı' };
    let yuklendi = false;
    while (Date.now() < bitis) {
      await bekle(600);
      let t;
      try { t = await chrome.tabs.get(tab.id); } catch (e) { break; }
      const adres = t.url || t.pendingUrl || '';
      if (!/^https?:/i.test(adres)) continue;
      if (t.status !== 'complete' && Date.now() < bitis - 7000) continue;
      if (!yuklendi) {
        try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['okuyucu.js'] }); yuklendi = true; } catch (e) { enIyi.hata = 'sayfa okunamadı'; continue; }
      }
      try {
        const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => firsatOku(document, location.href) });
        const b = r && r.result;
        if (b) {
          enIyi = b;
          if (iyi(b) && (b.price || Date.now() > bitis - 12000)) return b;
          if (b.blocked && Date.now() > bitis - 8000) return b;
        }
      } catch (e) {
        yuklendi = false; // sayfa değişti: okuyucuyu yeniden yükle
      }
    }
    return enIyi;
  } finally {
    try { if (pencere) await chrome.windows.remove(pencere.id); else if (tab) await chrome.tabs.remove(tab.id); } catch (e) { /* zaten kapandı */ }
  }
}

async function gorselGetir(url) {
  if (!/^https?:\/\//i.test(url)) throw new Error('Geçersiz görsel');
  const res = await fetch(url, { credentials: 'omit', cache: 'force-cache' });
  if (!res.ok) throw new Error(`Görsel indirilemedi (${res.status})`);
  const tur = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
  if (!/^image\//i.test(tur)) throw new Error('Görsel değil');
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 6000000) throw new Error('Görsel çok büyük');
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { mime: tur, b64: btoa(s) };
}

// ---------- WhatsApp Web: hazır gönderiyi açık WhatsApp sekmesine taşır (wa.js yerleştirir)
let waYuk = null;
async function waOku() {
  if (waYuk) return waYuk;
  try { const r = await chrome.storage.session.get('waYuk'); waYuk = r.waYuk || null; } catch (e) { /* oturum deposu yok */ }
  return waYuk;
}
async function waTemizle(id) {
  const y = await waOku();
  if (!y || (id && y.id !== id)) return;
  waYuk = null;
  try { await chrome.storage.session.remove('waYuk'); } catch (e) { /* yok */ }
}
async function waIlet(tabId, y) {
  try { const c = await chrome.tabs.sendMessage(tabId, { hedef: 'wa', tip: 'yuk', yuk: y }); return !!(c && c.ok); } catch (e) { return false; }
}
async function waGonder(v) {
  const y = {
    id: String(v.id || Date.now()),
    text: String(v.text || ''),
    b64: String(v.b64 || ''),
    mime: /^image\/[a-z0-9.+-]+$/i.test(v.mime || '') ? v.mime : 'image/jpeg',
    ad: String(v.ad || 'firsat.jpg').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120),
    at: Date.now(),
  };
  if (!y.b64) throw new Error('Görsel gelmedi');
  waYuk = y;
  try { await chrome.storage.session.set({ waYuk: y }); } catch (e) { /* bellekte kalır */ }
  const [tab] = await chrome.tabs.query({ url: WA + '*' });
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true });
    try { await chrome.windows.update(tab.windowId, { focused: true }); } catch (e) { /* odak verilemedi */ }
    if (!(await waIlet(tab.id, y))) {
      // Sekme eklenti kurulmadan önce açılmışsa yerleştiriciyi şimdi yükle; o da gönderiyi kendisi ister
      try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['wa.js'] }); } catch (e) { /* yüklenemedi */ }
      await bekle(400);
      await waIlet(tab.id, y);
    }
    return { sekme: 'acik' };
  }
  let pencere = null;
  try { pencere = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch (e) { pencere = null; }
  if (pencere && pencere.type === 'normal') {
    await chrome.tabs.create({ windowId: pencere.id, url: WA, active: true });
    try { await chrome.windows.update(pencere.id, { focused: true }); } catch (e) { /* odak verilemedi */ }
  } else {
    await chrome.windows.create({ url: WA, focused: true, type: 'normal' });
  }
  return { sekme: 'yeni' };
}
