// Stil çeşitliliği: her paylaşımda farklı sahne, mekân, ışık, renk, kamera, poz ve kıyafet.
// Son kullanılan seçimler hatırlanır ve tekrar seçilmez.

export const SCENES = [
  { id: 'auto', name: 'Otomatik', hint: 'Ürün türüne göre her seferinde farklı sahne' },
  { id: 'pose', name: 'Kutuyla poz', hint: 'Sen, ürünü kameraya gösteriyorsun' },
  { id: 'hands', name: 'Eller', hint: 'Yalnızca eller ürünü tutuyor' },
  { id: 'setup', name: 'Sistem vitrini', hint: 'Hazır sistem masada' },
  { id: 'laptop', name: 'Laptop', hint: 'Açık laptop, oyun ekranı' },
  { id: 'gear', name: 'Masa çekimi', hint: 'Ürün masada, kahraman çekim' },
  { id: 'studio', name: 'Stüdyo', hint: 'Kaide üstünde ürün çekimi' },
];

const SCENE_POOLS = {
  gpu: ['pose', 'hands', 'studio', 'pose', 'gear'],
  component: ['pose', 'hands', 'studio', 'gear'],
  system: ['setup', 'pose', 'setup'],
  laptop: ['laptop', 'pose', 'gear'],
  monitor: ['setup', 'gear', 'pose'],
  peripheral: ['gear', 'hands', 'pose', 'studio'],
};

const ALL = ['pose', 'hands', 'setup', 'laptop', 'gear', 'studio'];
const o = (id, tr, en, extra = {}) => ({ id, tr, en, ...extra });

export const DIMS = {
  place: {
    label: 'Mekân',
    options: [
      o('gaming', 'Oyun odası', 'a gaming room with a glass-panel PC, RGB fans and shelves of hardware boxes'),
      o('scandi', 'Sade çalışma odası', 'a minimal Scandinavian home office with a light-oak desk, white walls and a few plants'),
      o('loft', 'Endüstriyel loft', 'an industrial loft with an exposed brick wall, black metal shelving and warm Edison bulbs'),
      o('skyline', 'Gece şehir manzarası', 'a high-rise apartment at night with floor-to-ceiling windows and a blurred city skyline'),
      o('stream', 'Yayıncı odası', 'a cozy streamer bedroom with LED strips, acoustic foam panels and a ring light'),
      o('store', 'Teknoloji mağazası', 'a modern electronics store aisle with blurred shelves (no readable signs or prices)', { not: ['setup'] }),
      o('paper', 'Renkli fon', 'a photo studio with a seamless colored paper backdrop'),
      o('arena', 'E-spor sahnesi', 'an esports arena stage with blurred crowd lights and big screens (no readable text)'),
      o('rooftop', 'Çatı terası', 'a rooftop terrace at sunset overlooking the city', { not: ['setup'] }),
      o('cyber', 'Neon fütüristik oda', 'a futuristic cyberpunk-style room with holographic panels and neon tubes (no readable signs)'),
      o('workshop', 'Atölye masası', 'a maker workshop desk with tools, cables and a green cutting mat'),
      o('retro', "Retro 80'ler", 'a retro 1980s-inspired room with a CRT monitor, cassette tapes and synthwave colors'),
      o('cafe', 'Kafe masası', 'a cozy café table by a large window, with a latte nearby', { not: ['setup'] }),
      o('living', 'Salon', 'a modern living room with a sofa, a large TV and warm floor lamps'),
      o('dark', 'Karanlık oda', 'a dark room lit mostly by screen glow, desk in the foreground'),
      o('white', 'Beyaz masa', 'a clean white tabletop against a light grey wall with soft shadows'),
      o('plants', 'Ahşap ve bitkiler', 'a warm wooden desk surrounded by lush green plants'),
      o('garage', 'Garaj stüdyo', 'a converted garage studio with a concrete floor, pegboard wall and LED panels'),
    ],
  },
  light: {
    label: 'Işık',
    options: [
      o('daylight', 'Gün ışığı', 'soft natural daylight from a large window'),
      o('golden', 'Altın saat', 'warm golden-hour sunlight with a gentle lens flare'),
      o('neon', 'Mavi-magenta neon', 'cool blue neon with a magenta rim light'),
      o('tealorange', 'Sinematik turuncu-turkuaz', 'cinematic teal-and-orange lighting'),
      o('spot', 'Tek spot', 'a dramatic single spotlight with deep shadows'),
      o('highkey', 'Parlak stüdyo', 'bright, even high-key softbox lighting'),
      o('tungsten', 'Sıcak lambalar', 'warm tungsten practical lamps'),
      o('rgb', 'RGB gökkuşağı', 'colorful RGB rainbow ambient glow'),
      o('screen', 'Ekran ışığı', 'moody low-key light from a monitor glow'),
      o('gels', 'Kırmızı-mavi jel', 'split lighting with red and blue colored gels'),
    ],
  },
  palette: {
    label: 'Renkler',
    options: [
      o('tealorange', 'Turuncu-turkuaz', 'orange and teal'),
      o('purplepink', 'Mor-pembe', 'purple and hot pink'),
      o('blackgold', 'Siyah-altın', 'black and gold'),
      o('whitesilver', 'Beyaz-gümüş', 'white, silver and light grey'),
      o('redblack', 'Kırmızı-siyah', 'red and black'),
      o('emerald', 'Zümrüt-siyah', 'emerald green and black'),
      o('pastel', 'Pastel', 'soft pastels (mint, peach, lilac)'),
      o('blues', 'Tek renk mavi', 'monochrome blues'),
      o('earth', 'Toprak tonları', 'warm earth tones (wood, beige, olive)'),
      o('yellow', 'Sarı-antrasit', 'electric yellow and charcoal'),
    ],
  },
  camera: {
    label: 'Kamera',
    options: [
      o('eye', 'Göz hizası', 'eye-level medium shot, 50mm lens'),
      o('low', 'Alt açı', 'low-angle hero shot, 24mm lens'),
      o('high', 'Hafif üst açı', 'slightly high angle, 35mm lens'),
      o('bokeh', 'Yakın plan, bokeh', 'close-up with creamy bokeh, 85mm lens'),
      o('wide', 'Geniş açı', 'wide shot that shows more of the room, 24mm lens', { not: ['studio', 'hands'] }),
      o('dutch', 'Eğik açı', 'dynamic tilted (dutch) angle'),
      o('sym', 'Simetrik', 'perfectly symmetrical, centered composition'),
      o('thirds', 'Üçte bir', 'rule-of-thirds composition with the product slightly off-center'),
      o('flatlay', 'Tepeden', 'top-down flat lay view', { only: ['gear', 'hands'] }),
      o('selfie', 'Vlog selfie', 'vlog-style selfie perspective with a slight wide angle', { only: ['pose'] }),
    ],
  },
  mood: {
    label: 'Hava',
    options: [
      o('cine', 'Sinematik', 'cinematic film still'),
      o('thumb', 'Canlı thumbnail', 'bold, vibrant YouTube-thumbnail look'),
      o('ecom', 'Temiz e-ticaret', 'clean, premium e-commerce look'),
      o('editorial', 'Dergi', 'editorial magazine look'),
      o('film', 'Film greni', 'analog film photo with subtle grain'),
      o('ad', 'Reklam afişi', 'high-contrast commercial advertising look'),
      o('dreamy', 'Yumuşak', 'soft, dreamy look'),
      o('launch', 'Lansman', 'futuristic tech product launch look'),
    ],
  },
  person: {
    label: 'Kişi',
    options: [
      o('beard', 'Kısa saçlı, sakallı', 'a young man in his mid-twenties with short dark hair and a neatly trimmed beard', { only: ['pose'], g: 'm' }),
      o('curly', 'Kıvırcık saçlı', 'a young man with curly brown hair, clean-shaven', { only: ['pose'], g: 'm' }),
      o('glasses', 'Gözlüklü', 'a young man with black-framed glasses and short wavy hair', { only: ['pose'], g: 'm' }),
      o('bun', 'Uzun saçlı, topuzlu', 'a man in his late twenties with long dark hair tied in a small bun and light stubble', { only: ['pose'], g: 'm' }),
      o('blond', 'Sarışın', 'a young man with short blond hair and light stubble', { only: ['pose'], g: 'm' }),
      o('fade', 'Kısa yanlar, ince bıyık', 'a young man with a modern fade haircut and a thin mustache', { only: ['pose'], g: 'm' }),
      o('salt', 'Kırlaşmış saçlı', 'a man in his late thirties with salt-and-pepper hair and a short beard', { only: ['pose'], g: 'm' }),
      o('beanie', 'Bereli', 'a young man wearing a plain beanie, with a short dark beard', { only: ['pose'], g: 'm' }),
      o('ginger', 'Kızıl saçlı', 'a young man with short ginger hair and freckles', { only: ['pose'], g: 'm' }),
      o('f-long', 'Uzun koyu saçlı kadın', 'a young woman with long dark hair', { only: ['pose'], g: 'f' }),
      o('f-bob', 'Kısa saçlı kadın', 'a young woman with a short bob haircut', { only: ['pose'], g: 'f' }),
      o('f-curly', 'Kıvırcık saçlı kadın', 'a young woman with voluminous curly hair', { only: ['pose'], g: 'f' }),
      o('f-glasses', 'Gözlüklü kadın', 'a young woman with round glasses and a ponytail', { only: ['pose'], g: 'f' }),
    ],
  },
  pose: {
    label: 'Poz',
    options: [
      o('both', 'İki elle uzatıyor', 'holds the product box with both hands towards the camera with a big excited smile', { only: ['pose'], size: 'hand' }),
      o('face', 'Yüzünün yanında', 'holds the box next to their face and points at it with a surprised, open-mouth expression', { only: ['pose'], size: 'hand' }),
      o('thumb', 'Başparmak yukarı', 'gives a thumbs-up while holding the box in their other hand', { only: ['pose'], size: 'hand' }),
      o('hug', 'Kutuya sarılıyor', 'hugs the box happily and winks', { only: ['pose'], size: 'hand' }),
      o('unbox', 'Kutudan çıkarıyor', 'opens the box and lifts the product out, amazed', { only: ['pose'], size: 'hand' }),
      o('chair', 'Koltukta keyifli', 'leans back in a gaming chair holding the box on their lap with a confident grin', { only: ['pose'], size: 'hand' }),
      o('palm', 'Avucunda sunuyor', 'presents the product on their open palm like a showcase, with a calm confident smile', { only: ['pose'], size: 'hand' }),
      o('raise', 'Havaya kaldırıyor', 'raises the box above shoulder height in a celebratory pose', { only: ['pose'], size: 'hand' }),
      o('lean', 'Kameraya eğiliyor', 'leans towards the camera holding the box low, with a mischievous smile', { only: ['pose'], size: 'hand' }),
      o('point', 'Yanında, gösteriyor', 'sits next to the product on the desk and points at it, excited', { only: ['pose'], size: 'large' }),
      o('arms', 'Kollar kavuşuk', 'stands beside the product with arms crossed and a proud smile', { only: ['pose'], size: 'large' }),
      o('host', 'Elini uzatıp tanıtıyor', 'presents the product with an open hand, like a host introducing it', { only: ['pose'], size: 'large' }),
      o('desk', 'Masaya yaslanmış', 'leans on the desk next to the product, relaxed and smiling at the camera', { only: ['pose'], size: 'large' }),
      o('wow', 'Şaşkın tepki', 'reacts with a wide-eyed "wow" expression, hands near their cheeks, the product prominent beside them', { only: ['pose'] }),
      o('h-hold', 'Kutuyu uzatıyor', 'two hands hold the retail box towards the camera', { only: ['hands'] }),
      o('h-point', 'Gösteriyor', 'one hand holds the product while the other points at it', { only: ['hands'] }),
      o('h-unbox', 'Kutudan çıkarıyor', 'hands lift the product out of its open box', { only: ['hands'] }),
      o('h-palm', 'Avuçta', 'the product rests on open palms', { only: ['hands'] }),
      o('h-angle', 'Açılı tutuş', 'one hand holds the box at an angle close to the camera', { only: ['hands'] }),
    ],
  },
  outfit: {
    label: 'Kıyafet',
    options: [
      o('hoodie', 'Siyah kapüşonlu', 'a plain black hoodie', { only: ['pose'] }),
      o('white', 'Beyaz tişört', 'a plain white t-shirt', { only: ['pose'] }),
      o('denim', 'Kot ceket', 'a denim jacket over a grey t-shirt', { only: ['pose'] }),
      o('olive', 'Haki gömlek', 'an olive overshirt', { only: ['pose'] }),
      o('bomber', 'Lacivert bomber', 'a navy bomber jacket', { only: ['pose'] }),
      o('red', 'Kırmızı tişört', 'a plain red t-shirt', { only: ['pose'] }),
      o('knit', 'Bej triko', 'a beige knit sweater', { only: ['pose'] }),
      o('flannel', 'Ekose gömlek', 'a flannel shirt over a black t-shirt', { only: ['pose'] }),
    ],
  },
};

export function dimsFor(scene) {
  if (scene === 'studio') return ['light', 'palette', 'camera', 'mood'];
  if (scene === 'pose') return ['place', 'light', 'palette', 'camera', 'mood', 'person', 'pose', 'outfit'];
  if (scene === 'hands') return ['place', 'light', 'palette', 'camera', 'mood', 'pose'];
  return ['place', 'light', 'palette', 'camera', 'mood'];
}

export function optionsFor(dim, scene, kind, gender = 'male') {
  const large = kind === 'system' || kind === 'monitor';
  return DIMS[dim].options.filter((x) => {
    if (x.only && !x.only.includes(scene)) return false;
    if (x.not && x.not.includes(scene)) return false;
    if (dim === 'person' && gender !== 'mixed' && x.g !== (gender === 'female' ? 'f' : 'm')) return false;
    if (dim === 'pose' && scene === 'pose' && x.size && x.size !== (large ? 'large' : 'hand')) return false;
    return true;
  });
}

export const optionById = (dim, id) => DIMS[dim]?.options.find((x) => x.id === id) || null;

export function pickScene(kind, recent = []) {
  const pool = SCENE_POOLS[kind] || SCENE_POOLS.component;
  const last = recent[0]?.scene;
  const cands = pool.filter((s) => s !== last);
  const list = cands.length ? cands : pool;
  return list[Math.floor(Math.random() * list.length)];
}

// Yeni stil tarifi: son kullanılanları tekrarlamaz; keep ile bazı seçimler korunur
export function pickRecipe({ scene, kind = 'component', recent = [], keep = {}, gender = 'male' }) {
  const eff = scene && scene !== 'auto' ? scene : pickScene(kind, recent);
  const r = { scene: eff };
  for (const dim of dimsFor(eff)) {
    const opts = optionsFor(dim, eff, kind, gender);
    if (!opts.length) continue;
    if (keep[dim] && opts.some((x) => x.id === keep[dim])) { r[dim] = keep[dim]; continue; }
    const used = recent.map((x) => x?.[dim]).filter(Boolean);
    const avoid = new Set(used.slice(0, Math.min(opts.length - 1, 6)));
    const pool = opts.filter((x) => !avoid.has(x.id));
    const from = pool.length ? pool : opts;
    r[dim] = from[Math.floor(Math.random() * from.length)].id;
  }
  return r;
}

// Sahne değişince uyumsuz seçimleri yenile, uyumluları koru
export function adaptRecipe(recipe, scene, kind, recent = [], gender = 'male') {
  const keep = { ...(recipe || {}) };
  delete keep.scene;
  return pickRecipe({ scene, kind, recent, keep, gender });
}

export function recipeSummary(r) {
  if (!r) return '';
  const parts = [];
  for (const dim of dimsFor(r.scene)) {
    const x = optionById(dim, r[dim]);
    if (x) parts.push(x.tr);
  }
  return parts.join(', ');
}

export function recipeEnglish(r) {
  const out = {};
  for (const dim of Object.keys(DIMS)) {
    const x = optionById(dim, r?.[dim]);
    if (x) out[dim] = x.en;
  }
  return out;
}
