// Gemini istemleri: görsel (uygulama ve API için), düzeltme, ürün bilgisi, yorum, başlık
import { compareLine } from './caption.js';
import { fmtPrice, pillText, trUpper } from './format.js';
import { recipeEnglish } from './style.js';

const ASPECT_WORD = { '1:1': 'square', '4:5': 'portrait', '9:16': 'vertical story' };
const BANNER_PCT = { '1:1': 32, '4:5': 26, '9:16': 19 };

function sceneSentence(scene, R, who) {
  switch (scene) {
    case 'pose':
      return `${who} ${R.pose || 'holds the product box towards the camera with an excited smile'}, wearing ${R.outfit || 'a plain t-shirt'} (no logos on clothing). The product is large, sharp and fully visible, roughly a third of the frame.`;
    case 'hands':
      return `Close-up: ${R.pose || 'two hands hold the retail box towards the camera'}; only hands and forearms are visible, no face. The product is large, sharp and the clear focus.`;
    case 'setup':
      return 'The product is a complete gaming desktop PC standing on a desk: tempered-glass side panel, glowing RGB fans and visible components, next to a monitor showing a colorful, generic game-like scene (no recognizable game, no logos) and an RGB keyboard.';
    case 'laptop':
      return 'The laptop stands open on a desk at a slight three-quarter angle, its screen showing a vivid, colorful, generic game-like scene (no recognizable game).';
    case 'gear':
      return 'Hero shot of the product on a desk, large and in sharp focus, with only a few complementary props.';
    case 'studio':
    default:
      return 'The product (and its retail box, if it has one) stands on a glossy podium as a premium studio product shot, with light haze and subtle reflections.';
  }
}

function designBlock(o) {
  const { post, store, settings, hasLogo } = o;
  const price = fmtPrice(post.price);
  const pill = pillText(post);
  const color = store?.color || '#FF9900';
  const navy = settings.bannerColor || '#0E1A29';
  const theme = post.theme || 'steps';
  const L = ['', 'GRAPHIC DESIGN — finish it as an advertisement with a clean, modern layout:'];
  if (theme === 'glass') L.push(`- Bottom: a large rounded frosted-glass card (dark, semi-transparent) spanning the width, with left-aligned text.`);
  else if (theme === 'brand') L.push(`- Bottom ~30%: a solid band in ${color} with left-aligned text; the price sits in a white rounded box.`);
  else L.push(`- Bottom ~30%: a solid deep navy (${navy}) banner made of stepped, left-aligned rows with rounded top-right corners.`);
  if (post.t1) L.push(`- Line 1, extra-bold white, large: "${post.t1}"`);
  if (post.t2) L.push(`- Line 2, medium-weight white: "${post.t2}"`);
  {
    const oldStr = post.oldOnImg && post.price && post.old > post.price ? `${fmtPrice(post.old)} TL` : '';
    const cmp = post.marketOnImg !== false ? compareLine(post)?.t : '';
    if (oldStr || cmp) L.push(`- Just above the price: ${oldStr ? `the old price "${oldStr}" in white with one thin red diagonal strike line (keep the digits readable)` : ''}${oldStr && cmp ? ', then ' : ''}${cmp ? `a green rounded pill with dark bold text "${cmp}"` : ''}.`);
  }
  if (price) L.push(`- Last line: the price in huge extra-bold type "${price} TL"${pill ? `, and to its right a white rounded pill with dark bold text "${pill}"` : ''}.`);
  if (store) {
    L.push(`- Top-left corner: a rounded badge hanging from the top edge, filled with ${color}, ${hasLogo ? 'containing the attached store logo, unchanged' : `with the store name "${store.name}" in bold`}.`);
    if (store.domain) L.push(`- Top-right corner: a dark rounded pill with a ${color} accent bar on its left and the text "${store.domain}" in white.`);
  }
  if (post.stock) L.push(`- A bold white sticker with red text: "${trUpper(post.stock)}".`);
  if (post.callout) L.push(`- A yellow rounded ribbon with dark text: "${post.callout}".`);
  // Kanal logosu sonradan uygulama tarafından sağ alt köşeye konur
  if (o.channelMark) L.push('- Bottom-right corner: keep a round area about 13% of the image width completely empty (no text, price, pill or sticker); a logo will be placed there afterwards.');
  L.push('Spell every quoted text exactly as written, with correct Turkish characters (ç, ğ, ı, İ, ö, ş, ü). Add no other text, prices or watermarks.');
  return L.join('\n');
}

// target: 'app' (Gemini uygulamasına ekli görsellerle) | 'api' (etiketli referanslarla)
export function buildImagePrompt(o) {
  const { post, recipe, scene, hasMe, prodCount = 0, useSearch = false, hasStyle = false, target = 'app' } = o;
  const R = recipeEnglish(recipe);
  const app = target === 'app';
  const who = hasMe
    ? (app ? 'The person from the attached reference photo' : 'The person from the character reference photos')
    : (R.person ? R.person[0].toUpperCase() + R.person.slice(1) : 'A friendly, energetic young man in his twenties with short dark hair');
  const aspect = post.aspect || '1:1';
  const L = [];
  L.push(`Create a photorealistic, high-quality ${ASPECT_WORD[aspect] || 'square'} advertisement photo for a Turkish tech-deals social media channel. Aspect ratio ${aspect}.`);
  L.push('');
  L.push(`SCENE: ${sceneSentence(scene, R, who)}`);
  if (scene === 'pose' && !hasMe) L.push('PERSON: an original, non-famous person who must not resemble any celebrity or real public figure; photorealistic skin and a natural, friendly expression.');
  if (R.place) L.push(`SETTING: ${R.place}.`);
  if (R.light) L.push(`LIGHTING: ${R.light}.`);
  if (R.palette) L.push(`COLOR PALETTE: ${R.palette} for the background, props and light (keep the product's real colors).`);
  if (R.camera) L.push(`CAMERA: ${R.camera}.`);
  if (R.mood) L.push(`STYLE: ${R.mood}.`);
  L.push('');
  L.push(`PRODUCT: "${post.name || post.t1}".${post.category ? ` Category: ${post.category}.` : ''}${post.appearance ? ` Appearance notes: ${post.appearance}` : ''}`);
  if (prodCount) {
    L.push(app
      ? `Reproduce the product and its retail packaging exactly like the attached product photo${prodCount > 1 ? 's' : ''}: same shape, colors, artwork, brand marks and printed model name. Do not invent a different design.`
      : `Reproduce the product and its retail packaging exactly like the product reference image${prodCount > 1 ? 's' : ''}: same shape, colors, artwork, brand marks and printed model name. Do not invent a different design.`);
  } else if (useSearch) {
    L.push('Search the web for images of this exact model and its retail box, and reproduce their real design faithfully (shape, colors, artwork, brand marks).');
  } else {
    L.push('Show realistic retail packaging that matches this exact model and brand.');
  }
  if (hasMe) L.push(app
    ? 'IDENTITY: keep the face, facial features, hairstyle, skin tone and build exactly as in the attached reference photo; natural, photorealistic expression.'
    : 'IDENTITY: the person must be the same as in the character reference photos — keep the face, facial features, hairstyle, skin tone and build identical; natural, photorealistic expression.');
  if (hasStyle) L.push('Match only the color grading and finish of the style reference image, not its product, layout or text.');

  if (post.mode === 'full') {
    L.push(designBlock(o));
  } else {
    const pct = BANNER_PCT[aspect] || 30;
    L.push('');
    if (o.settings?.bgFit === 'fill') {
      L.push(`COMPOSITION: keep the product large and clearly visible in the upper ${100 - pct}% of the frame. The bottom ${pct}% will be covered by a text banner later, so place only non-essential content there (desk surface, lower torso, background). Keep the top-left and top-right corners calm; small badges will go there.`);
    } else {
      // Görsel bandın üstüne bütünüyle sığdırılır: alt boşluğa gerek yok, ürün kırpılmasın
      L.push('COMPOSITION: the whole image will be shown uncropped above a text banner, so use the full frame: keep the product large, centered and completely inside the frame with a small margin on every side; nothing important may touch the edges. Keep the top-left and top-right corners calm; small badges will go there.');
    }
    L.push('NO TEXT: do not add any overlay text, captions, prices, stickers, logos or watermarks. Text physically printed on the real product or its box is fine.');
  }
  const extra = String(post.extra || '').trim();
  if (extra) { L.push(''); L.push(`EXTRA INSTRUCTIONS (in Turkish, follow them): ${extra}`); }
  L.push('');
  L.push('Follow the setting, lighting, palette, camera and style choices above exactly so this image looks clearly different from a generic tech ad.');
  return L.join('\n');
}

export function buildRefinePrompt({ instruction, mode, hasMe }) {
  return [
    'Edit the provided image.',
    `Change request (in Turkish): ${instruction}`,
    `Keep everything else the same: ${hasMe ? 'the same person with an identical face, ' : ''}the same product and packaging, composition, aspect ratio and lighting.`,
    mode === 'full' ? 'Keep all existing text exactly as it is unless the request asks to change it.' : 'Keep the image free of any overlay text, prices, stickers or logos.',
  ].join('\n');
}

export function buildExtractPrompt({ url, hint, storeName, shot }) {
  const L = ['Türkiye\'deki bir teknoloji fırsat kanalı için ürün bilgisi çıkar.'];
  if (url) L.push(`Ürün linki: ${url}`, 'Bu linki aç (yönlendirmeleri izle) ve sayfadaki bilgileri kullan. Sayfa açılmazsa ürün adı ipucuyla aynı ürünü Google\'da bul.');
  if (shot) L.push('Ekteki görsel ürün sayfasının ekran görüntüsü; ürün adını ve fiyatları buradan oku.');
  if (storeName) L.push(`Mağaza: ${storeName}`);
  if (hint) L.push(`Ürün adı ipucu: ${hint}`);
  L.push('', 'Yalnızca geçerli bir JSON nesnesi döndür (açıklama ya da kod bloğu yazma):', `{
  "urun_adi": "mağazadaki tam ürün adı",
  "kategori": "ekran kartı | işlemci | anakart | ram | ssd | güç kaynağı | kasa | soğutucu | monitör | laptop | hazır sistem | klavye | mouse | kulaklık | diğer",
  "gorsel_baslik_1": "marka + seri + model, en fazla 24 karakter (ör. Palit GeForce RTX 5070)",
  "gorsel_baslik_2": "öne çıkan teknik özellikler, en fazla 32 karakter (ör. Infinity 3 12GB 192Bit GDDR7)",
  "guncel_fiyat": 0,
  "eski_fiyat": 0,
  "taksit": 0,
  "gorunum": "ürünün ve kutusunun görünüşü, İngilizce 1-2 cümle (renkler, fan sayısı, kutu tasarımı)",
  "yorumlar": ["Kanal Üslubunda Kısa Yorum", "Her Kelimenin Baş Harfi Büyük", "En Fazla 45 Karakter"]
}`, 'Linki açamadıysan ve ürünü doğrulayamadıysan yalnızca {"hata": "okunamadi"} döndür; ürün adı ya da fiyat uydurma.', 'Fiyatlar TL cinsinden ondalıksız sayı olsun. Bulamadığın ya da emin olmadığın fiyat ve taksit için null yaz; tahmin etme. "guncel_fiyat" bu ürünün sepete ekle kutusundaki satış fiyatıdır. "eski_fiyat" yalnızca bu ürünün fiyatının hemen yanında üstü çizili gösterilen önceki ya da liste fiyatıdır; sayfadaki başka ürünlerin (öneriler, karşılaştırma tablosu, birlikte alınanlar, diğer satıcılar) fiyatlarını, taksit tutarlarını ve kargo ücretini asla yazma; yoksa null.');
  return L.join('\n');
}

export function buildCommentsPrompt({ post, storeName, pct }) {
  return `Türkiye'deki bir teknoloji fırsat kanalının WhatsApp paylaşımı için kısa yorum satırları yaz.
Ürün: ${post.name || post.t1}
Güncel fiyat: ${post.price ? fmtPrice(post.price) + ' TL' : 'bilinmiyor'}${post.old ? `\nEski fiyat: ${fmtPrice(post.old)} TL` : ''}${pct ? `\nİndirim: %${pct}` : ''}${storeName ? `\nMağaza: ${storeName}` : ''}${post.category ? `\nKategori: ${post.category}` : ''}
Kurallar: 5 farklı satır; her biri en fazla 45 karakter; Her Kelimenin Baş Harfi Büyük; emoji yok; doğrulanamayan iddia yok ("en ucuz", "stokta son" gibi). Örnek üslup: "3 Fanlı Bu Kartı Bu Fiyata Kaçırmayın", "Sadece 1080p FPS Oyun Sistemlerine Öneririm", "Fiyat/Performans Canavarı".
Yalnızca JSON dizi döndür: ["...", "..."]`;
}

export function buildTitlesPrompt(name) {
  return `Bu ürün adından, fırsat görselinin alt bandı için iki kısa satır üret.
Ürün adı: ${name}
1. satır: marka + seri + model, en fazla 24 karakter (ör. "Palit GeForce RTX 5070").
2. satır: öne çıkan teknik özellikler, en fazla 32 karakter (ör. "Infinity 3 12GB 192Bit GDDR7").
Kategori kelimesi (Ekran Kartı, Laptop vb.) yazma; model kodlarını koru.
Yalnızca JSON döndür: {"gorsel_baslik_1":"...","gorsel_baslik_2":"..."}`;
}
