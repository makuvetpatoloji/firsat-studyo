// WhatsApp ve Instagram paylaşım metinleri (kanalın mevcut formatıyla birebir)
import { fmtPrice, discount, autoLabel, toBold, strike, niceDiff, trLower } from './format.js';
import { supportLine } from './stores.js';

export function compareLine(post) {
  const ref = post.market, price = post.price;
  if (!ref || !price || ref <= price) return null;
  const d = niceDiff(ref - price);
  if (!d) return null;
  return post.marketType === 'toplama'
    ? { e: '👌', t: `Toplamasından ~${fmtPrice(d)} TL Daha Ucuz` }
    : { e: '🤞', t: `Piyasanın ~${fmtPrice(d)} TL Altında` };
}

export const labelFor = (post, pct) => (post.label && post.label !== 'auto' ? post.label : autoLabel(pct));

function boldHead(head, B) {
  const m = head.match(/^((?:\p{Extended_Pictographic}|️|‍)+\s*)(.+)$/u);
  return m ? `${m[1]}${B(m[2].trim())}` : B(head);
}

const CAT_TAGS = {
  'ekran kartı': '#ekrankartı', 'işlemci': '#işlemci', 'anakart': '#anakart', 'ram': '#ram', 'ssd': '#ssd', 'monitör': '#monitör',
  'laptop': '#laptop', 'hazır sistem': '#oyunbilgisayarı', 'klavye': '#klavye', 'mouse': '#mouse', 'kulaklık': '#kulaklık', 'kasa': '#kasa',
};
function hashtags(post, store, settings) {
  const base = String(settings.igHashtags || '').split(/[\s,]+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`));
  const extra = [];
  if (store) extra.push(`#${trLower(store.name).replace(/[^\p{L}\p{N}]/gu, '')}`);
  const m = `${post.t1} ${post.name}`.match(/\b(RTX|GTX|RX)\s?(\d{4})(?:\s?(Ti|SUPER|XTX|XT))?\b/i);
  if (m) extra.push(`#${(m[1] + m[2] + (m[3] || '')).toLowerCase()}`);
  const cat = CAT_TAGS[trLower(post.category || '')];
  if (cat) extra.push(cat);
  return [...new Set([...base, ...extra])].slice(0, 12).join(' ');
}

export function buildCaption(post, settings, platform = 'wa') {
  const wa = platform === 'wa';
  const store = post.storeId ? settings.stores[post.storeId] : null;
  const B = wa ? (s) => `*${s}*` : (s) => (settings.igBold ? toBold(s) : s);
  const S = wa ? (s) => `~${s}~` : (s) => strike(s);
  const L = [];
  const head = String(post.headline || settings.headlines?.[0] || '🔥 FIRSAT ALARMI!').trim();
  L.push(boldHead(head, B), '');
  const name = String(post.name || '').replace(/\s+/g, ' ').trim();
  if (name) L.push(`📦 ${B(name)}`, '');
  const pct = discount(post.price, post.old);
  if (post.price) L.push(`💰 Güncel Fiyat: ${B(`${fmtPrice(post.price)} TL`)}`);
  if (post.taksit > 1) L.push(`💳 Peşin Fiyatına ${post.taksit} Taksit`);
  if (pct) {
    L.push(`🏷️ Eski Fiyat: ${S(`${fmtPrice(post.old)} TL`)}`);
    L.push(`📉 %${pct} 🔥 ${B(labelFor(post, pct))}`);
  }
  const cmp = compareLine(post);
  if (cmp) L.push(`${cmp.e} ${cmp.t}`);
  for (const h of post.highs || []) if (String(h.t || '').trim()) L.push(`${h.e ? `${h.e} ` : ''}${h.t.trim()}`);
  if (store) L.push(`🛒 Mağaza: ${B(store.name)}`);
  for (const c of post.coms || []) if (String(c.t || '').trim()) L.push(`${c.e ? `${c.e} ` : ''}${c.t.trim()}`);
  if (store) L.push(`📢 Reklam | İş Birliği: ${store.name}`);
  L.push(`👇 ${supportLine(store, post.mobileOnly)} 👇`);
  const link = String(post.link || '').trim();
  if (wa) {
    if (link) L.push(`🔗 ${link}`);
  } else {
    if (settings.igKeepLink && link) L.push(`🔗 ${link}`);
    const igLine = String(settings.igLinkLine || '').trim();
    if (igLine) L.push(igLine);
  }
  if (post.mobileOnly) L.push('📱 Mobil uygulama üzerinden satın alınız.');
  if (!wa) {
    const tags = hashtags(post, store, settings);
    if (tags) L.push('', tags);
  }
  return L.join('\n');
}

// Önizleme için WhatsApp biçimlendirmesini HTML'e çevirir (linkler bozulmadan)
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function fmtWA(s) {
  return s
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)(?<!\s)\*(?=[\s).,!?:;]|$)/gm, '$1<strong>$2</strong>')
    .replace(/(^|[\s(])~(?!\s)([^~\n]+?)(?<!\s)~(?=[\s).,!?:;]|$)/gm, '$1<s>$2</s>')
    .replace(/(^|[\s(])_(?!\s)([^_\n]+?)(?<!\s)_(?=[\s).,!?:;]|$)/gm, '$1<em>$2</em>');
}
export function captionHTML(text, platform = 'wa') {
  const parts = String(text).split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) => {
    if (i % 2 === 1) { const e = esc(p); return `<a href="${e}" target="_blank" rel="noopener">${e}</a>`; }
    return platform === 'wa' ? fmtWA(esc(p)) : esc(p);
  }).join('');
}
