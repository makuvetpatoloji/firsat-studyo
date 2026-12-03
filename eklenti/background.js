// Fırsat Stüdyosu Okuyucu: linki kullanıcının kendi tarayıcısıyla açar (çerezler, gerçek tarayıcı kimliği)
const SURUM = chrome.runtime.getManifest().version;
const URUN = /hepsiburada\.com\/[^?#]*-pm?-[a-z0-9]{6,}|amazon\.[a-z.]+\/(?:[^?#]*\/)?(?:dp|gp\/product)\/[a-z0-9]{10}|n11\.com\/urun\/|incehesap\.com\/[^?#]*-fiyati-\d+|(gaming\.gen\.tr|pckolik\.com|trendyol\.com)\/[^?#]*[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i;
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const iyi = (b) => !!(b && b.urun && b.title && !b.blocked);

const WA = 'https://web.whatsapp.com/';
const geminiSayfasi = (sender) => /^https:\/\/gemini\.google\.com\//.test(sender.url || (sender.tab && sender.tab.url) || '');
const waSayfasi = (sender) => /^https:\/\/web\.whatsapp\.com\//.test(sender.url || (sender.tab && sender.tab.url) || '');

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (!sender.tab || !msg || typeof msg !== 'object' || msg.hedef) return;
  (async () => {
    try {
      // WhatsApp Web sekmesi yalnızca kendi bekleyen gönderisini alıp kapatabilir
      // Gemini sekmesi: yalnızca kendi işini alır, durumunu ve görseli bildirir
      if (geminiSayfasi(sender)) {
        const tabId = sender.tab.id;
        if (msg.type === 'gemini-is-al') { const k = await gIsOku(tabId); send({ sonuc: k ? k.is : null }); }
        else if (msg.type === 'gemini-durum') { await gDurum(tabId, msg); send({ sonuc: true }); }
        else if (msg.type === 'gemini-goster') { await gGoster(tabId); send({ sonuc: true }); }
        else if (msg.type === 'gemini-durdur') { await gBitir(tabId, { hata: 'iptal', metin: 'Gemini sekmesinden durduruldu.' }); send({ sonuc: true }); }
        else if (msg.type === 'gemini-gorsel') send({ sonuc: await gGorselUrl(tabId, msg.urls || []) });
        else if (msg.type === 'gemini-gorsel-veri') { await gTeslim(tabId, { b64: String(msg.b64 || ''), mime: msg.mime }); send({ sonuc: true }); }
        else if (msg.type === 'gemini-sohbet') { await gSohbetKaydet(tabId, msg.url, !!msg.adlandi); send({ sonuc: true }); }
        else if (msg.type === 'gemini-sohbet-bulundu') { await gSohbetBulundu(tabId, msg.url); send({ sonuc: true }); }
        else send({ hata: 'Bilinmeyen istek' });
        return;
      }
      if (waSayfasi(sender)) {
        if (msg.type === 'wa-al') send({ sonuc: await waOku() });
        else if (msg.type === 'wa-bitti') { await waTemizle(msg.id); send({ sonuc: true }); }
        else send({ hata: 'Bilinmeyen istek' });
        return;
      }
      if (msg.type === 'wa-gonder') send({ sonuc: await waGonder(msg.veri || {}) });
      else if (msg.type === 'gemini-olustur') send({ sonuc: await geminiBaslat(msg.veri || {}, sender) });
      else if (msg.type === 'gemini-iptal') { const b = await gIsBulId(String((msg.veri || {}).id || '')); if (b) await gBitir(b.tabId, { hata: 'iptal', metin: 'İptal edildi.', sessiz: true }); send({ sonuc: true }); }
      else if (msg.type === 'gemini-sonuc-al') { const id = String((msg.veri || {}).id || ''); const r = await chrome.storage.session.get('gs_' + id); send({ sonuc: r['gs_' + id] || null }); }
      else if (msg.type === 'gemini-sohbet-sifirla') { await chrome.storage.local.remove([SOHBET, SOHBET_AD]); send({ sonuc: true }); }
      else if (msg.type === 'gemini-alindi') { await chrome.storage.session.remove('gs_' + String((msg.veri || {}).id || '')); send({ sonuc: true }); }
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

// ---------- Gemini web: kullanıcının kendi Gemini aboneliğiyle, ayrı bir sekmede görsel üretimi
// İş sekmeye bağlı saklanır (gj_<sekme>): arka plan çalışanı uyusa da Gemini sekmesindeki betik işi sürdürür.
// Bütün görseller tek bir Gemini sohbetine yazılır: ilk işin sohbet adresi saklanır, sonraki işler o sohbeti açar.
const GEMINI_URL = 'https://gemini.google.com/app';
const SOHBET = 'geminiSohbet';
const SOHBET_AD = 'geminiSohbetAdli'; // adı verilmiş sohbetin adresi
const SOHBET_BASLIK = 'Tekno Yaşam Ürün Görselleri';
function sohbetAdresi(u) {
  const s = String(u || '').split('#')[0];
  return /^https:\/\/gemini\.google\.com\/(u\/\d+\/)?app\/[A-Za-z0-9_-]{6,}(\?[^\s]*)?$/.test(s) ? s : '';
}
// Sohbetin adresi eklentide ve uygulamada saklanır: eklenti yeniden kurulsa da uygulama aynı sohbeti söyler
async function gSohbetKaydet(tabId, url, adlandi) {
  const k = await gIsOku(tabId);
  const u = sohbetAdresi(url);
  if (!k || !u || k.is.sohbet === 'ayri') return;
  const yaz = { [SOHBET]: u };
  if (adlandi) yaz[SOHBET_AD] = u;
  await chrome.storage.local.set(yaz);
  const adli = adlandi || (await chrome.storage.local.get(SOHBET_AD))[SOHBET_AD] === u;
  await uygulamayaIlet(k, { tip: 'gemini-sohbet', url: u, ad: adli ? SOHBET_BASLIK : '' });
}
// Adres bilinmiyordu, içerik betiği sohbeti adıyla kenar listesinde buldu: iş o sohbette sürer
async function gSohbetBulundu(tabId, url) {
  const k = await gIsOku(tabId);
  const u = sohbetAdresi(url);
  if (!k || !u) return;
  k.is.sohbet = 'ortak'; k.is.adlandi = true;
  await gIsYaz(tabId, k);
  await chrome.storage.local.set({ [SOHBET]: u, [SOHBET_AD]: u });
  await uygulamayaIlet(k, { tip: 'gemini-sohbet', url: u, ad: SOHBET_BASLIK });
}
async function gIsleri() {
  const hepsi = await chrome.storage.session.get(null);
  return Object.entries(hepsi).filter(([k, v]) => k.startsWith('gj_') && v && v.is).map(([k, v]) => ({ tabId: Number(k.slice(3)), kayit: v }));
}
const gAnahtar = (tabId) => 'gj_' + tabId;
async function gIsOku(tabId) { const k = gAnahtar(tabId); return (await chrome.storage.session.get(k))[k] || null; }
async function gIsYaz(tabId, kayit) { await chrome.storage.session.set({ [gAnahtar(tabId)]: kayit }); }
async function gIsBulId(id) {
  const hepsi = await chrome.storage.session.get(null);
  for (const [k, v] of Object.entries(hepsi)) if (k.startsWith('gj_') && v && v.is && v.is.id === id) return { tabId: Number(k.slice(3)), kayit: v };
  return null;
}
async function uygulamayaIlet(kayit, olay) {
  try { await chrome.tabs.sendMessage(kayit.appTabId, { hedef: 'sayfa', ...olay, id: kayit.is.id }); return true; } catch (e) { return false; }
}
async function geminiBaslat(v, sender) {
  const is = {
    id: String(v.id || Date.now()),
    prompt: String(v.prompt || ''),
    arac: v.arac !== false,
    gorseller: (Array.isArray(v.gorseller) ? v.gorseller : []).slice(0, 8).map((g, i) => ({
      b64: String((g && g.b64) || ''),
      mime: /^image\/[a-z0-9.+-]+$/i.test((g && g.mime) || '') ? g.mime : 'image/jpeg',
      ad: String((g && g.ad) || `referans-${i + 1}.jpg`).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80),
    })).filter((g) => g.b64),
  };
  if (!is.prompt) throw new Error('İstem boş');
  // Önceki iş takılıp elle tamamlanmayı bekliyorsa onu kapat; hâlâ çalışan bir iş varsa bu istek ayrı sohbette yürür
  let mesgul = false;
  for (const { tabId, kayit } of await gIsleri()) {
    let acik = true;
    try { await chrome.tabs.get(tabId); } catch (e) { acik = false; }
    if (!acik) { await chrome.storage.session.remove(gAnahtar(tabId)); continue; }
    if (kayit.durum === 'elle' || Date.now() - (kayit.at || 0) > 6 * 60000) await gBitir(tabId, { sessiz: true, uygulamaKalsin: true });
    else mesgul = true;
  }
  // Önce uygulamanın sakladığı sohbet (eklenti yeniden kurulsa da kalır), yoksa eklentininki
  const yerel = await chrome.storage.local.get([SOHBET, SOHBET_AD]);
  const uygulama = v.sohbet && typeof v.sohbet === 'object' ? v.sohbet : {};
  const kayitli = sohbetAdresi(uygulama.url) || sohbetAdresi(yerel[SOHBET]);
  is.sohbet = mesgul ? 'ayri' : kayitli ? 'ortak' : 'yeni';
  is.baslik = SOHBET_BASLIK;
  is.adAra = !uygulama.sifir; // kullanıcı "Yeni sohbete geç" dediyse eski sohbet adıyla aranmaz
  is.adlandi = !!kayitli && ((sohbetAdresi(uygulama.url) === kayitli && uygulama.ad === SOHBET_BASLIK) || yerel[SOHBET_AD] === kayitli);
  const adres = is.sohbet === 'ortak' ? kayitli : GEMINI_URL;
  // Uygulamanın penceresi normal bir Chrome penceresiyse yanına, değilse (kurulu uygulama penceresi) son normal pencereye
  let windowId, index;
  try { const w = await chrome.windows.get(sender.tab.windowId); if (w.type === 'normal') { windowId = w.id; index = sender.tab.index + 1; } } catch (e) { /* yok */ }
  if (windowId === undefined) { try { const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); if (w && w.type === 'normal') windowId = w.id; } catch (e) { /* yok */ } }
  let tab;
  if (windowId !== undefined) tab = await chrome.tabs.create({ windowId, index, url: adres, active: false });
  else tab = (await chrome.windows.create({ url: adres, focused: false, state: 'minimized' })).tabs[0];
  await gIsYaz(tab.id, { is, appTabId: sender.tab.id, gosterildi: false, durum: 'calisiyor', at: Date.now() });
  return { kabul: true };
}
async function gGoster(tabId) {
  const k = await gIsOku(tabId);
  if (!k) return;
  k.gosterildi = true;
  await gIsYaz(tabId, k);
  try {
    const t = await chrome.tabs.update(tabId, { active: true });
    // Simge durumundaysa aç; büyütülmüş pencereyi küçültme
    const w = await chrome.windows.get(t.windowId);
    await chrome.windows.update(t.windowId, w.state === 'minimized' ? { focused: true, state: 'normal' } : { focused: true });
  } catch (e) { /* sekme kapanmış */ }
}
async function gDurum(tabId, m) {
  const k = await gIsOku(tabId);
  if (!k || m.id !== k.is.id) return;
  if (m.tip === 'hata') {
    // Takıldığı yerde kullanıcı görsün ve isterse elle tamamlasın; görsel çıkınca yine uygulamaya gider
    k.durum = 'elle';
    await gIsYaz(tabId, k);
    await uygulamayaIlet(k, { tip: 'gemini-hata', kod: String(m.kod || 'hata'), metin: String(m.metin || ''), teshis: m.teshis || null });
    await gGoster(tabId);
  } else {
    await uygulamayaIlet(k, { tip: 'gemini-ilerleme', kod: String(m.kod || ''), metin: String(m.metin || '') });
  }
}
async function gBitir(tabId, { hata, metin, sessiz, uygulamaKalsin } = {}) {
  const k = await gIsOku(tabId);
  await chrome.storage.session.remove(gAnahtar(tabId));
  try { await chrome.tabs.sendMessage(tabId, { hedef: 'gemini', tip: 'iptal' }); } catch (e) { /* yok */ }
  if (k && hata && !sessiz) await uygulamayaIlet(k, { tip: 'gemini-hata', kod: hata, metin: metin || '' });
  try { await chrome.tabs.remove(tabId); } catch (e) { /* zaten kapalı */ }
  if (k && !uygulamaKalsin) { try { const t = await chrome.tabs.update(k.appTabId, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); } catch (e) { /* yok */ } }
}
async function gGorselIndir(urls) {
  for (const u of urls) {
    if (!/^https:\/\/[a-z0-9.-]*(googleusercontent|google|gstatic)\.com\//i.test(String(u))) continue;
    for (const credentials of ['include', 'omit']) {
      try {
        const r = await fetch(u, { credentials });
        if (!r.ok) continue;
        const b = await r.blob();
        if (/^image\//.test(b.type) && b.size > 4000) return b;
      } catch (e) { /* sonraki */ }
    }
  }
  return null;
}
async function blobB64(b) {
  const u = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
async function gGorselUrl(tabId, urls) {
  const b = await gGorselIndir(urls);
  if (!b) return false;
  await gTeslim(tabId, { b64: await blobB64(b), mime: b.type });
  return true;
}
async function gTeslim(tabId, { b64, mime }) {
  const k = await gIsOku(tabId);
  if (!k || !b64) return;
  const sonuc = { b64, mime: /^image\//.test(mime || '') ? mime : 'image/png', at: Date.now() };
  // Uygulama sayfası bu arada yenilendiyse sonradan alabilsin
  try { await chrome.storage.session.set({ ['gs_' + k.is.id]: sonuc }); } catch (e) { /* çok büyükse yalnızca iletilir */ }
  await uygulamayaIlet(k, { tip: 'gemini-sonuc', ...sonuc });
  await gBitir(tabId, {});
}
// Gemini sekmesi Google girişine yönlenirse kullanıcıya göster
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url || !/^https:\/\/accounts\.google\.com\//.test(info.url)) return;
  const k = await gIsOku(tabId);
  if (!k || k.girisBildirildi) return;
  k.girisBildirildi = true;
  await gIsYaz(tabId, k);
  await uygulamayaIlet(k, { tip: 'gemini-hata', kod: 'giris', metin: 'Bu Chrome\'da Gemini\'ye giriş yapılmamış. Açılan sekmede Google hesabınla giriş yap, sonra yeniden dene.' });
  await gGoster(tabId);
});
// Kullanıcı Gemini sekmesini kapatırsa işi bırak
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const k = await gIsOku(tabId);
  if (!k) return;
  await chrome.storage.session.remove(gAnahtar(tabId));
  await uygulamayaIlet(k, { tip: 'gemini-hata', kod: 'kapandi', metin: 'Gemini sekmesi kapatıldı.' });
});
