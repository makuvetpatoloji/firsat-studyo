// Mağaza tanımları, link algılama ve destekli (affiliate) link yardımcıları

export const STORE_ORDER = ['amazon', 'hepsiburada', 'n11', 'incehesap', 'gaminggen', 'pckolik'];

export const SUPPORT_DEFAULT = 'Paylaştığım Linkten Satın Alarak Kanalıma Destek Olabilirsiniz';
export const SUPPORT_MOBILE_DEFAULT = 'Paylaştığım Linkten {mağaza} Mobil ile Alıp Destek Olabilirsiniz';

// hosts: bu mağazaya ait alan adları
// affHosts: yalnızca destekli (ortaklık) linklerde görülen kısa alan adları
// affMarks: linkte geçerse destekli sayılan işaretler (ör. Amazon "tag=")
// convert: normal linki destekli linke çeviren şablon ({url}, {url_kodlu})
// panel: destekli link üretilen sayfa (isteğe bağlı)
export const STORE_DEFAULTS = {
  amazon: {
    name: 'Amazon', domain: 'amazon.com.tr', color: '#FF9900', ink: '#111111', mobileOnly: false,
    hosts: ['amazon.com.tr', 'amazon.com', 'amzn.to', 'amzn.eu', 'amzn.com.tr', 'a.co', 'link.amazon'],
    affHosts: ['amzn.to', 'link.amazon'], affMarks: ['tag='], convert: '', panel: '',
    howTo: 'Tam Amazon linkini yapıştırınca ortaklık etiketin (tag) otomatik eklenir. Kısa link için ürün sayfasında SiteStripe → "Metin" linkini kullan.',
  },
  hepsiburada: {
    name: 'Hepsiburada', domain: 'hepsiburada.com', color: '#FF6000', ink: '#FFFFFF', mobileOnly: true,
    hosts: ['hepsiburada.com', 'hb.biz', 'app.hb.biz'],
    affHosts: ['app.hb.biz', 'hb.biz'], affMarks: [], convert: '', panel: '',
    howTo: 'Ürünü Hepsiburada uygulamasında aç, Paylaş\'a bas ve Fırsat Stüdyosu\'nu seç: Link Gelir linkin doğrudan buraya gelir.',
  },
  n11: {
    name: 'n11', domain: 'n11.com', color: '#E3262F', ink: '#FFFFFF', mobileOnly: true,
    hosts: ['n11.com', 'sl.n11.com'],
    affHosts: ['sl.n11.com'], affMarks: [], convert: '', panel: '',
    howTo: 'Influencer linkini n11 uygulamasından oluştur; Paylaş → Fırsat Stüdyosu ile doğrudan buraya gönder.',
  },
  incehesap: {
    name: 'İncehesap', domain: 'incehesap.com', color: '#1E63E9', ink: '#FFFFFF', mobileOnly: false,
    hosts: ['incehesap.com'], affHosts: [], affMarks: [], convert: '', panel: '',
    howTo: 'Linki "Paylaştıkça Kazan" panelinden oluştur. Ayarlar\'a panel adresini ve destekli link işaretini eklersen kontrolü uygulama yapar.',
  },
  gaminggen: {
    name: 'Gaming.Gen.TR', domain: 'gaming.gen.tr', color: '#7C3AED', ink: '#FFFFFF', mobileOnly: false,
    hosts: ['gaming.gen.tr', 'gaminggen.com.tr'], affHosts: [], affMarks: [], convert: '', panel: '',
    howTo: 'Destekli linki mağazanın ortaklık panelinden al. Ayarlar\'da link şablonu tanımlarsan normal link otomatik çevrilir.',
  },
  pckolik: {
    name: 'PcKolik', domain: 'pckolik.com', color: '#D7141A', ink: '#FFFFFF', mobileOnly: false,
    hosts: ['pckolik.com'], affHosts: [], affMarks: [], convert: '', panel: '',
    howTo: 'Destekli linki mağazanın ortaklık panelinden al. Ayarlar\'da link şablonu tanımlarsan normal link otomatik çevrilir.',
  },
};

const hostOf = (url) => {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
};
const hostMatch = (host, list = []) => list.some((h) => {
  const x = String(h || '').toLowerCase().trim().replace(/^www\./, '');
  return x && (host === x || host.endsWith(`.${x}`));
});

export function detectStore(url, stores) {
  const host = hostOf(url);
  if (!host) return null;
  for (const id of STORE_ORDER) if (hostMatch(host, stores[id]?.hosts)) return id;
  for (const id of Object.keys(stores)) if (!STORE_ORDER.includes(id) && hostMatch(host, stores[id]?.hosts)) return id;
  return null;
}

// Gemini / Google paylaşım linkleri ürün linki değildir
export function isGoogleUrl(url) {
  const h = hostOf(url);
  return /(^|\.)(google\.[a-z.]+|gemini\.google\.com|g\.co|goo\.gl|googleusercontent\.com|gstatic\.com)$/.test(h);
}

export function applyAmazonTag(url, tag) {
  const t = String(tag || '').trim();
  if (!t) return url;
  let u;
  try { u = new URL(url); } catch { return url; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!/^amazon\.[a-z.]+$/.test(host)) return url; // kısa linklere dokunma
  const m = u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin)\/([A-Z0-9]{10})/i);
  if (m) return `https://www.${host}/dp/${m[1].toUpperCase()}?tag=${encodeURIComponent(t)}`;
  u.searchParams.set('tag', t);
  return u.toString();
}

function fillTemplate(tpl, url) {
  let out = tpl.replaceAll('{url_kodlu}', encodeURIComponent(url)).replaceAll('{url_encoded}', encodeURIComponent(url));
  if (out.includes('{url}')) {
    const [before, after] = out.split('{url}');
    let rest = after || '';
    if (rest.startsWith('?') && url.includes('?')) rest = `&${rest.slice(1)}`;
    out = `${before}${url}${rest}`;
  }
  return out;
}

// Normal linki destekli linke çevirmeyi dener; çeviremezse null
export function convertAffiliate(url, storeId, store, settings) {
  if (!url || !store) return null;
  if (storeId === 'amazon' && settings.amazonTag) {
    const out = applyAmazonTag(url, settings.amazonTag);
    if (out !== url) return out;
  }
  const tpl = String(store.convert || '').trim();
  if (tpl && (tpl.includes('{url}') || tpl.includes('{url_kodlu}') || tpl.includes('{url_encoded}'))) {
    const out = fillTemplate(tpl, url);
    return out !== url ? out : null;
  }
  return null;
}

// 'aff' destekli görünüyor, 'plain' normal link, 'unknown' kontrol kuralı yok
export function affiliateStatus(url, storeId, store, settings) {
  if (!url || !store) return { state: 'none' };
  const host = hostOf(url);
  if (!host) return { state: 'none' };
  const low = url.toLowerCase();
  const marks = [...(store.affMarks || [])];
  if (storeId === 'amazon' && settings.amazonTag) marks.push(`tag=${settings.amazonTag.toLowerCase()}`);
  if (hostMatch(host, store.affHosts) || marks.some((m) => m && low.includes(String(m).toLowerCase()))) return { state: 'aff' };
  const hasRules = (store.affHosts || []).length || (store.affMarks || []).length;
  return { state: hasRules ? 'plain' : 'unknown' };
}

export function supportLine(store, mobile) {
  const name = store?.name || 'Mağaza';
  const tpl = mobile ? (store?.supportMobile || SUPPORT_MOBILE_DEFAULT) : (store?.support || SUPPORT_DEFAULT);
  return tpl.replaceAll('{mağaza}', name).replaceAll('{magaza}', name).replace(/\s+/g, ' ').trim();
}
