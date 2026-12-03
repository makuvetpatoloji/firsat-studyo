// Biçimlendirme ve küçük yardımcılar (Türkçe yerel ayarlarıyla)

export const trUpper = (s = '') => String(s).toLocaleUpperCase('tr-TR');
export const trLower = (s = '') => String(s).toLocaleLowerCase('tr-TR');
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
export const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

export function debounce(fn, ms) {
  let t;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.flush = (...a) => { clearTimeout(t); fn(...a); };
  return d;
}

// "58.499", "58,499", "1.299,90", "58499 TL" → sayı
export function parsePrice(input) {
  if (input == null || input === '') return null;
  if (typeof input === 'number') return Number.isFinite(input) && input > 0 ? input : null;
  let s = String(input).replace(/\s|TL|₺|TRY/gi, '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  const hasDot = s.includes('.'), hasComma = s.includes(',');
  if (hasDot && hasComma) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (hasComma) {
    const p = s.split(',');
    s = p.length === 2 && p[1].length <= 2 ? `${p[0]}.${p[1]}` : s.replace(/,/g, '');
  } else if (hasDot) {
    const p = s.split('.');
    if (!(p.length === 2 && p[1].length <= 2)) s = s.replace(/\./g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

const nf0 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function fmtPrice(n) {
  if (n == null || !Number.isFinite(+n)) return '';
  return Math.round(n * 100) % 100 === 0 ? nf0.format(n) : nf2.format(n);
}

// Otomatik okunan eski fiyat yalnızca makulse yazılır: güncel fiyattan yüksek ve indirim en fazla %50.
// Daha büyük "indirim" çoğunlukla yanlış okumadır (sayfadaki başka bir ürünün fiyatı, taksit tutarı vb.).
export const AUTO_OLD_MAX_PCT = 50;
export function checkOldPrice(price, old) {
  if (!old || !price) return { ok: false, pct: null, why: !price ? 'fiyat-yok' : 'yok' };
  if (old <= price) return { ok: false, pct: null, why: 'dusuk' };
  const oran = (old - price) / old;
  const pct = Math.round(oran * 100);
  return oran * 100 > AUTO_OLD_MAX_PCT ? { ok: false, pct, why: 'cok-buyuk' } : { ok: true, pct, why: '' };
}
export function discount(price, old) {
  if (!price || !old || old <= price) return null;
  const p = Math.round(((old - price) / old) * 100);
  return p >= 1 ? p : null;
}

export const LABELS = ['FIRSAT', 'GÜZEL FIRSAT', 'SÜPER FIRSAT', 'EFSANE FIRSAT', 'KAÇMAZ FIRSAT'];
export function autoLabel(pct) {
  if (!pct || pct < 5) return 'FIRSAT';
  if (pct < 15) return 'GÜZEL FIRSAT';
  if (pct < 25) return 'SÜPER FIRSAT';
  return 'EFSANE FIRSAT';
}

// Piyasa / toplama farkı: "~3.000" gibi yuvarlak sayı
export function niceDiff(d) {
  if (!d || d <= 0) return null;
  const step = d < 1000 ? 50 : d < 10000 ? 500 : 1000;
  return Math.max(step, Math.round(d / step) * step);
}

export function pillText(post) {
  const custom = str(post.pill);
  if (custom) return custom;
  return post.taksit > 1 ? `Peşin Fiyatına ${post.taksit} Taksit!` : '';
}

export function extractUrl(text = '') {
  const t = String(text || '');
  const m = t.match(/https?:\/\/[^\s<>"'“”]+/i);
  if (m) return m[0].replace(/[).,;!?]+$/, '');
  const m2 = t.match(/\b(?:www\.)[^\s<>"'“”]+/i);
  return m2 ? `https://${m2[0].replace(/[).,;!?]+$/, '')}` : '';
}

const SHARE_NOISE = [
  /hepsiburada'?da bu ürünü gördün mü\??/gi,
  /bu ürüne göz at:?/gi,
  /bu ürünü (incele|gör|beğendim)[.!:]*/gi,
  /(amazon\.com\.tr|hepsiburada|n11|incehesap|pckolik)'?(da|de|dan|den)\s+(gör|incele|satın al)\w*/gi,
  /check out this (product|deal)[^:]*:?/gi,
  /i found this on [^:]+:?/gi,
  /paylaşılan ürün:?/gi,
];
export function cleanShareText(text = '', url = '') {
  let t = String(text || '');
  if (url) t = t.split(url).join(' ');
  t = t.replace(/https?:\/\/\S+/gi, ' ');
  for (const re of SHARE_NOISE) t = t.replace(re, ' ');
  t = t.replace(/[|•\-–—:]+\s*$/g, '').replace(/\s+/g, ' ').trim();
  return t.length > 4 ? t.slice(0, 220) : '';
}

// Linkin kendisinden ürün adı çıkarır (ağ yok, anında). Ör. hepsiburada.com/msi-geforce-rtx-5070-...-p-HBC… → "MSI GeForce RTX 5070 …"
const SHORT_HOSTS = /(^|\.)(amzn\.(eu|to|com)|a\.co|hb\.biz|ty\.gl|bit\.ly|t\.co|tinyurl\.com|s\.n11\.com|sl\.n11\.com|n11\.gl)$/i;
const WRAP_PARAMS = ['ulp', 'url', 'u', 'murl', 'link', 'dl', 'target', 'redirect', 'r', 'to', 'deeplink'];
const TR_WORDS = {
  karti: 'kartı', kartlari: 'kartları', islemci: 'işlemci', islemcili: 'işlemcili', sogutucu: 'soğutucu', sogutucusu: 'soğutucusu', sogutma: 'soğutma',
  sivi: 'sıvı', guc: 'güç', kaynagi: 'kaynağı', kulaklik: 'kulaklık', kulakligi: 'kulaklığı', dizustu: 'dizüstü', masaustu: 'masaüstü',
  monitoru: 'monitörü', monitor: 'monitör', hoparlor: 'hoparlör', kasasi: 'kasası', bilgisayari: 'bilgisayarı', hazir: 'hazır',
  kirmizi: 'kırmızı', yesil: 'yeşil', sari: 'sarı', gumus: 'gümüş', acik: 'açık', koyu: 'koyu', ozel: 'özel', surum: 'sürüm', surumu: 'sürümü',
  cift: 'çift', tasinabilir: 'taşınabilir', sarj: 'şarj', sarjli: 'şarjlı', akilli: 'akıllı', isikli: 'ışıklı', aydinlatmali: 'aydınlatmalı',
  cekirdek: 'çekirdek', cekirdekli: 'çekirdekli', hizli: 'hızlı', yuksek: 'yüksek', cozunurluk: 'çözünürlük', cozunurluklu: 'çözünürlüklü',
  ayakli: 'ayaklı', koltugu: 'koltuğu', klavyesi: 'klavyesi', faresi: 'faresi', icin: 'için', ile: 'ile', ve: 've', uyumlu: 'uyumlu',
  ustu: 'üstü', ekrani: 'ekranı', kablolu: 'kablolu', kablosuz: 'kablosuz', baglanti: 'bağlantı', dongulu: 'döngülü', buyuk: 'büyük', kucuk: 'küçük',
  sessiz: 'sessiz', mekanik: 'mekanik', turkce: 'türkçe', turkiye: 'türkiye', garantili: 'garantili', distributor: 'distribütör', urun: 'ürün',
};
const LOWER_WORDS = new Set(['için', 'ile', 've', 'veya']);
const CASED = {
  geforce: 'GeForce', radeon: 'Radeon', ryzen: 'Ryzen', intel: 'Intel', nvidia: 'NVIDIA', amd: 'AMD', msi: 'MSI', asus: 'ASUS', hp: 'HP', lg: 'LG',
  aoc: 'AOC', tuf: 'TUF', rog: 'ROG', oem: 'OEM', rtx: 'RTX', gtx: 'GTX', rx: 'RX', ssd: 'SSD', hdd: 'HDD', nvme: 'NVMe', rgb: 'RGB', argb: 'ARGB',
  usb: 'USB', hdmi: 'HDMI', dp: 'DP', oled: 'OLED', qd: 'QD', ips: 'IPS', va: 'VA', tn: 'TN', fhd: 'FHD', qhd: 'QHD', uhd: 'UHD', wqhd: 'WQHD',
  hd: 'HD', led: 'LED', lcd: 'LCD', ram: 'RAM', cpu: 'CPU', gpu: 'GPU', psu: 'PSU', atx: 'ATX', matx: 'mATX', itx: 'ITX', pcie: 'PCIe',
  wifi: 'WiFi', oc: 'OC', ti: 'Ti', xt: 'XT', xtx: 'XTX', x3d: 'X3D', wd: 'WD', xfx: 'XFX', nzxt: 'NZXT', zotac: 'ZOTAC', asrock: 'ASRock',
  gigabyte: 'GIGABYTE', hyperx: 'HyperX', steelseries: 'SteelSeries', powercolor: 'PowerColor', deepcool: 'DeepCool', macbook: 'MacBook',
  ipad: 'iPad', iphone: 'iPhone', playstation: 'PlayStation', xbox: 'Xbox', ddr4: 'DDR4', ddr5: 'DDR5', gddr6: 'GDDR6', gddr6x: 'GDDR6X', gddr7: 'GDDR7',
  m2: 'M.2', hz: 'Hz', mhz: 'MHz', ghz: 'GHz', tkl: 'TKL', anc: 'ANC', dpi: 'DPI', ms: 'ms', gb: 'GB', tb: 'TB', mb: 'MB', vr: 'VR', ai: 'AI', ups: 'UPS',
};
const ID_TOKEN = /^(?:[a-z]{0,4}\d{6,}[a-z0-9]*|hb[a-z0-9]{8,}|[a-z0-9]{12,})$/i;
function prettyToken(raw) {
  const low = raw.toLowerCase();
  if (CASED[low]) return CASED[low];
  let m;
  if ((m = low.match(/^(\d+(?:[.,]\d+)?)(gb|tb|mb|w|v|mm|cm)$/))) return m[1] + m[2].toUpperCase();
  if ((m = low.match(/^(\d+(?:[.,]\d+)?)(hz|mhz|ghz)$/))) return m[1] + { hz: 'Hz', mhz: 'MHz', ghz: 'GHz' }[m[2]];
  if ((m = low.match(/^(\d+)(mah)$/))) return `${m[1]}mAh`;
  if ((m = low.match(/^(\d+)x(\d+)(gb|tb)$/))) return `${m[1]}x${m[2]}${m[3].toUpperCase()}`;
  if (/^i[3579]$/.test(low)) return low;
  if (/^cl\d+$/.test(low)) return low.toUpperCase();
  if (/\d/.test(low) && /[a-z]/.test(low)) return raw === low ? low.toUpperCase() : raw;
  const tr = TR_WORDS[low];
  if (tr && LOWER_WORDS.has(tr)) return tr;
  if (raw !== low && !tr) return raw; // linkte zaten büyük-küçük harf varsa (Amazon) koru
  const w = tr || low;
  return trUpper(w.charAt(0)) + w.slice(1);
}
// Mağazanın ürün sayfası adresi mi (ana sayfa, kategori ya da uygulama sayfası değil)?
export function isProductUrl(u = '') {
  return /hepsiburada\.com\/[^?#]*-pm?-[a-z0-9]{6,}/i.test(u)
    || /amazon\.[a-z.]+\/(?:[^?#]*\/)?(?:dp|gp\/product)\/[a-z0-9]{10}/i.test(u)
    || /n11\.com\/urun\//i.test(u)
    || /incehesap\.com\/[^?#]*-fiyati-\d+/i.test(u)
    || /(gaming\.gen\.tr|pckolik\.com|trendyol\.com)\/[^?#]*[a-z0-9]+-[a-z0-9]+-[a-z0-9]+/i.test(u);
}
export function nameFromUrl(url, depth = 0) {
  let u;
  try { u = new URL(url); } catch { return ''; }
  for (const k of WRAP_PARAMS) {
    const v = u.searchParams.get(k);
    if (v && depth < 2 && /^https?:\/\//i.test(v)) { const n = nameFromUrl(v, depth + 1); if (n) return n; }
  }
  if (SHORT_HOSTS.test(u.hostname)) return '';
  const segs = u.pathname.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  let seg = '';
  const dp = segs.findIndex((x) => /^(dp|gp)$/i.test(x));
  if (dp > 0) seg = segs[dp - 1];
  if (!seg) {
    const cands = segs.filter((x) => (x.match(/[-_]/g) || []).length >= 2 && !/^[A-Z0-9]{10}$/.test(x));
    seg = cands.sort((a, b) => b.length - a.length)[0] || '';
  }
  if (!seg) return '';
  // Trendyol: marka ayrı klasörde (/deepcool/ak620-…)
  if (/trendyol\./i.test(u.hostname) && segs.length >= 2 && !/[-_]/.test(segs[0]) && !seg.toLowerCase().startsWith(segs[0].toLowerCase())) seg = `${segs[0]}-${seg}`;
  seg = seg.replace(/\.(html?|aspx?|php)$/i, '')
    .replace(/-pm?-[a-z0-9]{6,}$/i, '')
    .replace(/-fiyati(-\d+)?$/i, '')
    .replace(/[-_](\d{5,}|[a-z]{1,4}\d{6,}[a-z0-9]*)$/i, '');
  const toks = seg.split(/[-_+\s]+/).filter(Boolean).filter((t) => !ID_TOKEN.test(t));
  while (toks.length && /^(fiyati|fiyat|urun|satin|al|indirim|kampanya)$/i.test(toks[toks.length - 1])) toks.pop();
  if (toks.length < 2) return '';
  const out = toks.map(prettyToken).join(' ')
    .replace(/\b(\d{1,2}) (\d)(?= (?:İnç|Inç|Inch|FHD|QHD|UHD|WQHD|OLED|IPS|HD|\d+Hz)\b)/g, '$1,$2') // 15 6 FHD → 15,6 FHD
    .replace(/\b(\d) (\d{1,2}) (?=GHz\b)/g, '$1,$2 ') // 4 70 GHz → 4,70 GHz
    .replace(/\s+/g, ' ').trim();
  return out.length > 140 ? out.slice(0, 140).replace(/\s\S*$/, '') : out;
}

// Mağaza sayfası başlığını ürün adına çevirir ("… Fiyatı - Taksit Seçenekleri", ": Amazon.com.tr: Bilgisayar" gibi ekleri atar)
const STORE_TAIL = /\s*[|:\-–—]\s*(hepsiburada(\.com)?|n11(\.com)?|İncehesap(\.com)?|incehesap(\.com)?|pckolik(\.com)?|gaming\.?gen\.?tr|amazon\.com\.tr)\b.*$/i;
const GENERIC_TITLE = /^(amazon(\.com)?(\.tr)?|robot check|access denied|just a moment\W*|attention required\W*.*|\d{3}\s.*|sayfa bulunamad.*|hepsiburada|n11|incehesap|İncehesap|pckolik|gaming\.?gen\.?tr|error|hata|ürün bulunamad.*)$/i;
export function cleanPageTitle(t = '') {
  let s = String(t || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/^amazon\.com\.tr\s*:\s*/i, '').replace(/\s*:\s*amazon\.com\.tr\b.*$/i, '');
  s = s.replace(STORE_TAIL, '').replace(/\s+(fiyatı|fiyatları)(\s*[-|,].*|\s+ve\s+.*|\s*)$/i, '').replace(/\s*[|\-–—:]\s*$/, '').trim();
  if (s.length < 4 || GENERIC_TITLE.test(s)) return '';
  return s.length > 160 ? s.slice(0, 160).replace(/\s\S*$/, '') : s;
}

// Görsel başlığı için ürün adını iki satıra böler
const CATS = ['ekran kartı', 'grafik kartı', 'işlemci', 'anakart', 'bellek', 'ram', 'ssd', 'hdd', 'harddisk', 'güç kaynağı', 'psu', 'kasa', 'sıvı soğutma',
  'işlemci soğutucusu', 'işlemci soğutucu', 'soğutucusu', 'soğutucu', 'oyuncu monitörü', 'gaming monitör', 'monitör', 'oyun bilgisayarı', 'oyuncu bilgisayarı', 'gaming laptop',
  'oyuncu dizüstü bilgisayarı', 'dizüstü bilgisayar', 'laptop', 'notebook', 'oyuncu klavyesi', 'klavye', 'oyuncu mouse', 'mouse', 'fare',
  'oyuncu kulaklığı', 'kulaklık', 'mikrofon', 'oyuncu koltuğu', 'masaüstü bilgisayar', 'hazır sistem', 'bilgisayar', 'gaming', 'oyuncu'];
function stripCategory(s) {
  let out = s.trim(), changed = true;
  while (changed) {
    changed = false;
    const low = trLower(out);
    for (const c of CATS) {
      if (low.endsWith(` ${c}`) || low.endsWith(`(${c})`)) {
        out = out.slice(0, out.length - c.length - 1).replace(/[\s(\-–,]+$/, '').trim();
        changed = true;
        break;
      }
    }
  }
  return out;
}
function fitWords(text, max) {
  const out = [];
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    if ((out.join(' ') + ' ' + w).trim().length > max) break;
    out.push(w);
  }
  return out.join(' ') || String(text).slice(0, max);
}
const UNIT_RE = /^\d+(?:[.,]\d+)?(gb|tb|mb|mhz|ghz|w|hz|bit|mm|inç|inch|"|cm|ms|dpi)$/i;
const SUFFIX_RE = /^(ti|super|xt|xtx|x3d|k|kf|f|oc|pro|max)$/i;
export function splitTitle(name = '') {
  let s = String(name).replace(/\s+/g, ' ').trim();
  if (!s) return ['', ''];
  s = stripCategory(s);
  s = s.replace(/\b(RTX|GTX|RX|ARC)\s?(\d{3,4})/gi, (m, a, b) => `${a.toUpperCase()} ${b}`)
    .replace(/\b(\d{3,4})(Ti|SUPER|Super|XTX|XT)\b/g, '$1 $2');
  if (s.includes('|')) {
    const segs = s.split('|').map((x) => x.trim()).filter(Boolean);
    let first = segs[0];
    if (first.includes(':')) first = first.split(':').slice(1).join(':').trim() || first.split(':')[0].trim();
    const l1 = segs.length > 1 ? `${first} + ${segs[1]}` : first;
    const rest = segs.slice(2).filter((x) => !/^oem( paket)?$/i.test(x));
    return [fitWords(l1, 34), fitWords(rest.join(' / '), 40)];
  }
  const toks = s.split(' ');
  const isAnchor = (t) => !UNIT_RE.test(t) && !t.startsWith('(') && (/\d{3,5}/.test(t) || (/\d/.test(t) && /[a-z]/i.test(t) && t.length >= 4));
  let a = toks.findIndex((t, i) => i > 0 && isAnchor(t));
  if (a >= 0 && a + 1 < toks.length && SUFFIX_RE.test(toks[a + 1])) a += 1;
  let l1, l2;
  if (a >= 0 && toks.slice(0, a + 1).join(' ').length <= 30) {
    l1 = toks.slice(0, a + 1).join(' ');
    l2 = toks.slice(a + 1).join(' ');
  } else {
    l1 = fitWords(s, 26);
    l2 = s.slice(l1.length).trim();
  }
  return [l1, fitWords(l2, 40)];
}

// Ürün türü (sahne seçimi için)
export function guessKind(name = '', category = '') {
  const t = trLower(`${name} ${category}`);
  if (/(laptop|notebook|dizüstü|macbook)/.test(t)) return 'laptop';
  if (/(oem|hazır sistem|oyun bilgisayar|oyuncu bilgisayar|masaüstü bilgisayar|gaming pc|game garaj)/.test(t) || (String(name).split('|').length > 2)) return 'system';
  if (/(monitör|monitor)/.test(t)) return 'monitor';
  if (/(mouse|fare|klavye|kulaklık|mikrofon|mousepad|gamepad|kontrolcü|webcam|hoparlör|koltuk)/.test(t)) return 'peripheral';
  if (/(rtx|gtx|radeon|\brx\s?\d|ekran kartı|geforce|grafik kartı)/.test(t)) return 'gpu';
  return 'component';
}

// Instagram için Unicode kalın + üstü çizili
const boldCp = (c) => {
  const n = c.codePointAt(0);
  if (n >= 65 && n <= 90) return String.fromCodePoint(0x1d5d4 + n - 65);
  if (n >= 97 && n <= 122) return String.fromCodePoint(0x1d5ee + n - 97);
  if (n >= 48 && n <= 57) return String.fromCodePoint(0x1d7ec + n - 48);
  return null;
};
const TR_DECOMP = { Ç: 'Ç', Ş: 'Ş', Ğ: 'Ğ', Ö: 'Ö', Ü: 'Ü', İ: 'İ', ç: 'ç', ş: 'ş', ğ: 'ğ', ö: 'ö', ü: 'ü' };
export function toBold(s) {
  let out = '';
  for (const ch of String(s)) {
    const d = TR_DECOMP[ch];
    if (d) { out += boldCp(d[0]) + d.slice(1); continue; }
    out += boldCp(ch) || ch;
  }
  return out;
}
export const strike = (s) => [...String(s)].map((c) => `${c}̶`).join('');

export function slugify(s = '', max = 40) {
  return trLower(s).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max) || 'paylasim';
}

export function fmtDate(ts) {
  try {
    return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
  } catch { return ''; }
}

export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
