// Tekno Yaşam — Fırsat Stüdyosu: ana modül
import { setupSlideTabs } from './tabs.js';
import { kvGet, kvSet, histPut, histAll, histDel, histPrune, sharedTake } from './db.js';
import { STORE_ORDER, STORE_DEFAULTS, SUPPORT_DEFAULT, SUPPORT_MOBILE_DEFAULT, detectStore, isGoogleUrl, convertAffiliate, affiliateStatus } from './stores.js';
import { parsePrice, fmtPrice, discount, LABELS, autoLabel, splitTitle, guessKind, extractUrl, cleanShareText, nameFromUrl, cleanPageTitle, isProductUrl, uid, debounce, str, slugify, fmtDate, pillText, trLower, checkOldPrice } from './format.js';
import { buildCaption, captionHTML, compareLine } from './caption.js';
import { SCENES, DIMS, dimsFor, optionsFor, pickRecipe, adaptRecipe, recipeSummary } from './style.js';
import { buildImagePrompt, buildRefinePrompt, buildExtractPrompt, buildCommentsPrompt, buildTitlesPrompt } from './prompts.js';
import * as G from './gemini.js';
import * as R from './resolver.js';
import * as N from './native.js';
import { Composer, loadFonts, THEMES } from './composer.js';
import { normalizeImage, blobToBase64, bitmapOf, makeThumb, blobToDataURL, dataURLToBlob, isImageFile } from './img.js';
import { shareFiles, copyText, copyImage, downloadBlob, canShareFiles } from './share.js';

const APP_VERSION = '1.11.0';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const isTouch = () => matchMedia('(pointer: coarse)').matches;
const isStandalone = () => matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches || navigator.standalone === true;
const AWAIT_MS = 6 * 3600 * 1000;

const HIGH_CHIPS = [
  { e: '👉', t: 'Son 1 Ayın En Düşük Fiyatı' },
  { e: '👉', t: 'Son 3 Ayın En Düşük Fiyatı' },
  { e: '👉', t: 'Tüm Zamanların En Düşük Fiyatı' },
  { e: '🎟️', t: 'Sepette Ek İndirim' },
  { e: '⏳', t: 'Sınırlı Süre' },
];
const COM_CHIPS = [
  { e: '😎', t: 'Bu Fiyata Kaçırmayın' },
  { e: '⚠️', t: 'BU FİYATA SON 2 ÜRÜN', sel: '2' },
  { e: '😎', t: 'Sadece 1080p FPS Oyun Sistemlerine Öneririm' },
  { e: '💡', t: 'Fiyat/Performans Canavarı' },
];
const EMOJIS = ['👉', '🤞', '👌', '😎', '⚠️', '🔥', '⚡', '💥', '✅', '⭐', '🎯', '🎮', '💡', '🚀', '⏳', '🎟️', '🎁', '💪', '🏆', '❗', '📌', '🛍️', '💸', '🧊'];
const HEADLINES = ['🔥 FIRSAT ALARMI!', '⚡ FLAŞ FIRSAT!', '🚨 STOK ALARMI!', '📉 FİYAT DÜŞTÜ!', '💥 EFSANE FİYAT!'];
const TAKSITS = [0, 2, 3, 4, 5, 6, 8, 9, 10, 12];

// ---------- DOM yardımcıları
function el(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of [].concat(kids)) if (c != null && c !== false) n.append(c);
  return n;
}
function icon(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('class', 'ic');
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(ns, 'use');
  u.setAttribute('href', `#${id}`);
  s.append(u);
  return s;
}

// ---------- Durum
const state = {
  settings: null, post: null, capTab: 'wa', busy: 0, abort: null,
  exportBlob: null, exportTimer: 0, renderVer: 0, installPrompt: null,
  suggestions: [], emojiFor: null, swReg: null, urls: {}, composer: null, pendingImg: null, fillCtrl: null, fillTask: null, resolveCtrl: null, resolveTask: null, resolverWarned: false, resolverOldWarned: false,
};

function defaultSettings() {
  const stores = {};
  for (const id of STORE_ORDER) stores[id] = { ...structuredClone(STORE_DEFAULTS[id]), support: SUPPORT_DEFAULT, supportMobile: SUPPORT_MOBILE_DEFAULT, logoSquare: null, logoWide: null };
  return {
    v: 1, channel: 'Tekno Yaşam', engine: 'app',
    apiKey: '', imageModel: '', textModel: '', models: { image: [], text: [] }, modelsAt: 0, imageSize: '2K',
    headlines: [...HEADLINES],
    igLinkLine: '🔗 Ürün Linki Profilimde ve Hikayemde', igKeepLink: false, igBold: false,
    igHashtags: '#teknoyaşam #fırsat #indirim #teknoloji #oyunbilgisayarı',
    amazonTag: '', bannerColor: '#0E1A29', exportType: 'image/jpeg', rotateTheme: false, lastTheme: 'steps',
    resolverUrl: '', resolverDraftKey: '', handoffChoice: '', logoPack: 0, waTarget: '', bgFit: 'fit', textSize: 'm', webGemini: 'on', extHint: '',
    geminiChat: { url: '', ad: '' },
    channelLogo: null, channelLogoSet: false,
    person: [], personGender: 'male', style: null, setupDismissed: false, backupKey: false, recent: [], stores,
  };
}
function mergeSettings(saved) {
  const d = defaultSettings();
  if (!saved || typeof saved !== 'object') return d;
  const s = { ...d, ...saved, models: { ...d.models, ...(saved.models || {}) }, stores: {} };
  for (const id of STORE_ORDER) {
    const def = d.stores[id], sv = saved.stores?.[id] || {};
    s.stores[id] = { ...def, ...sv, howTo: def.howTo };
    for (const k of ['hosts', 'affHosts', 'affMarks']) if (!Array.isArray(s.stores[id][k])) s.stores[id][k] = def[k];
  }
  if (!Array.isArray(s.headlines) || !s.headlines.length) s.headlines = d.headlines;
  if (!Array.isArray(s.person)) s.person = [];
  if (!Array.isArray(s.recent)) s.recent = [];
  if (!['app', 'api'].includes(s.engine)) s.engine = 'app';
  if (!['male', 'female', 'mixed'].includes(s.personGender)) s.personGender = 'male';
  return s;
}

const kindOf = (p = state.post) => guessKind(p.name, p.category);
const curStore = () => (state.post.storeId ? state.settings.stores[state.post.storeId] : null);
const hasContent = (p = state.post) => !!(p.link || p.name || p.price || p.bg);

function nextTheme(last) {
  const ids = THEMES.map((t) => t.id);
  return ids[(ids.indexOf(last) + 1) % ids.length] || 'steps';
}
function newPost() {
  const s = state.settings;
  const p = {
    id: uid(), createdAt: Date.now(), link: '', storeId: null, name: '', nameSrc: '', category: '', appearance: '',
    price: null, priceSrc: '', old: null, market: null, marketType: 'piyasa', taksit: 0, label: 'auto', headline: '',
    mobileOnly: false, mobileTouched: false, highs: [], coms: [], t1: '', t2: '', titlesAuto: true,
    scene: 'auto', recipe: null, recipeKind: '', recipeTouched: false,
    mode: 'hybrid', aspect: '1:1', theme: s.rotateTheme ? nextTheme(s.lastTheme) : 'steps',
    useMe: true, search: true, extra: '',
    prod: [], bg: null, bgPrev: [], bgSig: '', bgSource: null, awaiting: 0, webJob: null,
    pill: '', stock: '', callout: '', badges: true, discBadge: false, oldOnImg: false, mobileStrip: true, channelMark: true,
    capWA: null, capIG: null, grounding: null,
  };
  p.recipe = pickRecipe({ scene: 'auto', kind: 'component', recent: s.recent, gender: s.personGender });
  p.recipeKind = 'component';
  return p;
}
function normalizePost(p) {
  const d = newPost();
  for (const k of Object.keys(d)) if (!(k in p)) p[k] = d[k];
  if (!Array.isArray(p.prod)) p.prod = [];
  if (!Array.isArray(p.bgPrev)) p.bgPrev = [];
  return p;
}

const saveSettings = debounce(() => kvSet('settings', state.settings).catch((e) => console.warn(e)), 300);
const saveDraft = debounce(() => kvSet('draft', state.post).catch((e) => console.warn(e)), 450);
function changed({ render = true } = {}) { saveDraft(); if (render) scheduleRender(); else updateCaption(); }

// ---------- Nesne URL'leri (küçük resimler için)
function objUrl(group, blob) {
  const u = URL.createObjectURL(blob);
  (state.urls[group] ||= []).push(u);
  return u;
}
function revokeUrls(group) { (state.urls[group] || []).forEach((u) => URL.revokeObjectURL(u)); state.urls[group] = []; }

// ---------- Bildirim
let toastTimer = 0;
function toast(msg, { action = null, timeout = 4500, kind = '' } = {}) {
  const t = $('#toast');
  clearTimeout(toastTimer);
  t.className = `toast ${kind}`;
  t.replaceChildren(el('span', { text: msg }));
  if (action) t.append(el('button', { type: 'button', onclick: () => { hideToast(); action.fn(); } }, action.label));
  try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch { /* popover yok */ }
  requestAnimationFrame(() => t.classList.add('show'));
  if (timeout) toastTimer = setTimeout(hideToast, timeout);
}
function hideToast() {
  const t = $('#toast');
  t.classList.remove('show');
  setTimeout(() => { try { if (!t.classList.contains('show')) t.hidePopover(); } catch { /* yok */ } }, 220);
}
function showError(e) {
  console.error(e);
  const code = e?.code;
  let action = null;
  if (code === 'auth' || code === 'model') action = { label: 'Ayarlar', fn: () => openSettings('gemini') };
  if (code === 'billing') action = { label: 'Gemini uygulamasına geç', fn: () => setEngine('app') };
  toast(e?.message || String(e), { kind: 'err', timeout: 10000, action });
}
function needKey(msg) {
  toast(msg, { action: { label: 'Anahtar ekle', fn: () => openSettings('gemini') }, timeout: 8000 });
}

// ---------- Meşgul durumu ve üretim katmanı
function busy(d) {
  state.busy = Math.max(0, state.busy + d);
  const on = state.busy > 0;
  document.body.dataset.busy = on ? '1' : '';
  $$('[data-action="primary"]').forEach((b) => b.setAttribute('aria-busy', String(on)));
}
function showGen(text, cancellable = false) {
  $('#genStatus').hidden = false;
  $('#genText').textContent = text;
  $('#btnCancel').hidden = !cancellable;
}
function hideGen() { $('#genStatus').hidden = true; }
function flash() {
  const w = $('#canvasWrap');
  w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash');
}
function showPane(p) {
  document.body.dataset.pane = p;
  $$('.panes [data-pane]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.pane === p)));
  if (matchMedia('(max-width: 979px)').matches) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

// ---------- Görsel oluşturma ve dışa aktarma
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; renderNow(); });
}
async function renderNow() {
  const p = state.post, s = state.settings, st = curStore();
  const safe = (pr) => Promise.resolve(pr).catch(() => null);
  const [bg, prod, sq, wd, ch] = await Promise.all([
    safe(p.bg ? bitmapOf(p.bg) : null), safe(p.prod[0] ? bitmapOf(p.prod[0].blob) : null),
    safe(st?.logoSquare ? bitmapOf(st.logoSquare) : null), safe(st?.logoWide ? bitmapOf(st.logoWide) : null),
    safe(s.channelLogo ? bitmapOf(s.channelLogo) : null),
  ]);
  state.composer.render({ bg, prod, post: p, store: st, logos: { square: sq, wide: wd, channel: ch }, settings: s });
  state.renderVer++;
  updateCaption();
  updateStamp();
  updateCTA();
  invalidateExport();
}
function invalidateExport() {
  state.exportBlob = null;
  clearTimeout(state.exportTimer);
  state.exportTimer = setTimeout(() => { exportBlob().catch(() => {}); }, 800);
}
async function exportBlob() {
  if (state.exportBlob) return state.exportBlob;
  const ver = state.renderVer;
  const b = await state.composer.toBlob(state.settings.exportType || 'image/jpeg', 0.92);
  if (ver === state.renderVer) state.exportBlob = b;
  return b;
}
function fileName(ext) {
  const p = state.post;
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  const e = ext || ((state.settings.exportType || '').includes('png') ? 'png' : 'jpg');
  return `${slugify(state.settings.channel || 'firsat', 16)}-${slugify(p.t1 || p.name || 'firsat', 36)}-${stamp}.${e}`;
}
const imageSig = (p) => JSON.stringify({
  n: p.name, r: p.recipe, me: p.useMe, m: p.mode, a: p.aspect, x: p.extra, pr: p.prod.map((x) => x.id),
  ...(p.mode === 'full' ? { t1: p.t1, t2: p.t2, pz: p.price, pl: pillText(p), st: p.storeId, sk: p.stock, cl: p.callout, th: p.theme } : {}),
});

// ---------- Metin
function captionFor(pl) {
  const m = pl === 'wa' ? state.post.capWA : state.post.capIG;
  return m ?? buildCaption(state.post, state.settings, pl);
}
function updateCaption() {
  const pl = state.capTab;
  const text = captionFor(pl);
  $('#capView').innerHTML = captionHTML(text, pl);
  $('#tabWA').setAttribute('aria-selected', String(pl === 'wa'));
  $('#tabIG').setAttribute('aria-selected', String(pl === 'ig'));
  $('#capView').setAttribute('aria-labelledby', pl === 'wa' ? 'tabWA' : 'tabIG');
  const manual = (pl === 'wa' ? state.post.capWA : state.post.capIG) != null;
  $('#capManual').hidden = !manual;
  $('#btnCapAuto').hidden = !manual;
  if (!$('#capEditWrap').hidden && document.activeElement !== $('#capEdit')) $('#capEdit').value = text;
}

// ---------- Form senkronu
function fillSelect(sel, items, value) {
  sel.replaceChildren(...items.map(([v, t]) => new Option(t, v)));
  if (value != null) sel.value = String(value);
}
function setSeg(sel, value) {
  $$(`${sel} [data-v]`).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === String(value))));
}
function renderHeadlines() {
  const hs = state.settings.headlines.length ? state.settings.headlines : HEADLINES;
  const cur = state.post.headline && !hs.includes(state.post.headline) ? [state.post.headline, ...hs] : hs;
  fillSelect($('#fHeadline'), cur.map((h) => [h, h]), state.post.headline || hs[0]);
}
function renderStoreChips() {
  const wrap = $('#storeChips');
  wrap.replaceChildren(...STORE_ORDER.map((id) => {
    const st = state.settings.stores[id];
    return el('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(state.post.storeId === id), 'data-id': id, style: `--c:${st.color}` }, [el('span', { class: 'dot' }), st.name]);
  }));
}
function renderSceneChips() {
  $('#sceneChips').replaceChildren(...SCENES.map((sc) => el('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(state.post.scene === sc.id), 'data-id': sc.id, title: sc.hint }, sc.name)));
}
function renderThemeSeg() {
  $('#themeSeg').replaceChildren(...THEMES.map((t) => el('button', { type: 'button', role: 'radio', 'data-v': t.id, 'aria-checked': String(state.post.theme === t.id) }, t.name)));
}
function ensureRecipe() {
  const p = state.post;
  if (!p.recipe || !p.recipe.scene) { p.recipe = pickRecipe({ scene: p.scene, kind: kindOf(), recent: state.settings.recent, gender: state.settings.personGender }); p.recipeKind = kindOf(); }
  return p.recipe;
}
function renderStyle() {
  const p = state.post;
  const r = ensureRecipe();
  const sceneName = SCENES.find((x) => x.id === r.scene)?.name || '';
  $('#styleSum').textContent = `${p.scene === 'auto' ? `${sceneName}: ` : ''}${recipeSummary(r)}`;
  const wrap = $('#styleSelects');
  wrap.replaceChildren();
  for (const dim of dimsFor(r.scene)) {
    const opts = optionsFor(dim, r.scene, kindOf(), state.settings.personGender);
    const sel = el('select', { id: `sty-${dim}`, 'data-dim': dim });
    for (const o of opts) sel.append(new Option(o.tr, o.id));
    sel.value = r[dim] || '';
    wrap.append(el('div', { class: 'field' }, [el('label', { for: `sty-${dim}` }, DIMS[dim].label), sel]));
  }
  $('#useMeRow').hidden = !(r.scene === 'pose' && state.settings.person.length);
}
function renderLines() {
  for (const [key, listId] of [['highs', '#linesHigh'], ['coms', '#linesCom']]) {
    $(listId).replaceChildren(...state.post[key].map((ln, i) => el('li', { class: 'line' }, [
      el('button', { type: 'button', class: 'emo', 'data-list': key, 'data-i': i, 'aria-label': 'Emoji seç' }, ln.e || '·'),
      el('input', { type: 'text', value: ln.t, 'data-list': key, 'data-i': i, 'aria-label': key === 'highs' ? 'Fiyat notu' : 'Kısa yorum' }),
      el('button', { type: 'button', class: 'icon-btn', 'data-del': '1', 'data-list': key, 'data-i': i, 'aria-label': 'Satırı sil' }, icon('i-x')),
    ])));
  }
}
function renderQuickChips() {
  const mk = (arr, list) => arr.map((c, i) => el('button', { type: 'button', class: 'chip add', 'data-list': list, 'data-i': i }, `+ ${c.e} ${c.t}`));
  $('#chipsHigh').replaceChildren(...mk(HIGH_CHIPS, 'highs'));
  $('#chipsCom').replaceChildren(...mk(COM_CHIPS, 'coms'));
}
function renderSuggestions() {
  $('#chipsSuggest').replaceChildren(...state.suggestions.map((t, i) => el('button', { type: 'button', class: 'chip sugg', 'data-i': i }, `+ 😎 ${t}`)));
}
function renderProdThumbs() {
  revokeUrls('prod');
  const kids = state.post.prod.map((x, i) => el('div', { class: 'thumb' }, [
    el('img', { src: objUrl('prod', x.blob), alt: `Ürün görseli ${i + 1}` }),
    el('button', { type: 'button', class: 'x', 'data-i': i, 'aria-label': 'Görseli kaldır' }, icon('i-x')),
  ]));
  if (state.post.prod.length < 6) kids.push(el('button', { type: 'button', class: 'thumb-add', 'data-add': '1', 'aria-label': 'Ürün görseli ekle' }, icon('i-plus')));
  $('#prodThumbs').replaceChildren(...kids);
}
function updateStamp() {
  const p = state.post;
  const pct = discount(p.price, p.old);
  const st = $('#discStamp');
  if (pct) {
    const txt = `%${pct}`;
    if (st.dataset.v !== txt) {
      st.dataset.v = txt;
      st.replaceChildren(document.createTextNode(txt), el('small', {}, 'indirim'));
      st.hidden = false;
      st.classList.remove('hit'); void st.offsetWidth; st.classList.add('hit');
    }
  } else { st.hidden = true; st.dataset.v = ''; }
  const autoOpt = $('#fLabel option[value="auto"]');
  if (autoOpt) autoOpt.textContent = `Otomatik (${autoLabel(pct)})`;
  fitPrice();
}
// Büyük fiyat etikete sığmazsa yazısı küçülür: dar pencerede ya da küçük telefonda rakamlar kesilmez
const FIELD_SIZING = !!globalThis.CSS?.supports?.('field-sizing', 'content');
function fitPrice() {
  const inp = $('#fPrice');
  if (!FIELD_SIZING || !inp?.offsetParent) return;
  inp.style.fontSize = '';
  let size = parseFloat(getComputedStyle(inp).fontSize);
  while (inp.scrollWidth > inp.clientWidth + 1 && size > 22) {
    size -= 2;
    inp.style.fontSize = `${size}px`;
  }
}
function setupPriceFit() {
  let w0 = 0;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (w === w0) return;
    w0 = w;
    if (w) fitPrice();
  }).observe($('.pricetag'));
}
function updateMarket() {
  const p = state.post;
  setSeg('#marketSeg', p.marketType);
  const cmp = compareLine(p);
  const h = $('#marketHint');
  if (cmp) h.textContent = `Metne${p.marketOnImg !== false ? ' ve görsele' : ''} eklenecek: ${cmp.e} ${cmp.t}`;
  else if (p.market && p.price && p.market <= p.price) h.textContent = 'Karşılaştırma fiyatı güncel fiyattan yüksek olmalı; satır eklenmedi.';
  else h.textContent = 'Piyasa ya da parça parça toplama fiyatını yazarsan metne ve görsele "Piyasanın ~3.000 TL Altında" gibi bir satır eklenir.';
}
function updateAff() {
  const p = state.post, s = state.settings, st = curStore();
  const row = $('#affRow');
  if (!st) { row.hidden = true; return; }
  row.hidden = false;
  const stateEl = $('#affState');
  const conv = p.link ? convertAffiliate(p.link, p.storeId, st, s) : null;
  const status = p.link ? affiliateStatus(p.link, p.storeId, st, s).state : 'none';
  stateEl.dataset.s = status;
  stateEl.hidden = status === 'none';
  stateEl.textContent = status === 'aff' ? `Destekli ${st.name} linki görünüyor.`
    : status === 'plain' ? 'Bu link destekli görünmüyor: bu haliyle komisyon almayabilirsin.'
      : status === 'unknown' ? "Bu mağaza için destekli link kontrolü tanımlı değil (Ayarlar → Mağazalar)." : '';
  $('#btnAffConvert').hidden = !(conv && conv !== p.link && status !== 'aff');
  $('#btnAffOpen').hidden = !(p.link && status === 'plain' && isTouch());
  $('#btnAffPanel').hidden = !(st.panel && status !== 'aff');
  $('#affHow').textContent = status === 'aff' ? '' : st.howTo || '';
  $('#affHow').hidden = status === 'aff';
}
function updateEngine() {
  const s = state.settings;
  setSeg('#engineSeg', s.engine);
  setSeg('#sEngineSeg', s.engine);
  const app = s.engine === 'app';
  const web = webGemini();
  $('#btnGenText').textContent = app && !web ? "Gemini'de oluştur" : 'Görsel oluştur';
  $('#btnRefs').hidden = !(app && !isTouch() && !web);
  $('#sWebGemini').value = s.webGemini || 'on';
  // Bu cihazda ya da bu modda işe yaramayan ayarlar görünmesin
  $('#webGeminiField').hidden = isTouch() || !app;
  $('#handoffField').hidden = !isTouch() || !app;
  $('#styleField').hidden = app;
  $('#btnCopyImg').hidden = isTouch();
  $('#engineHint').textContent = app
    ? (web
      ? "Görsel, bu Chrome'da açık Gemini hesabınla ayrı bir sekmede arka planda oluşturulur; ek ücret yok (ücretsiz hesapta da çalışır, Plus'ta günlük sınır daha yüksek). Bitince kendiliğinden buraya gelir; sekme kapanır."
      : isTouch()
      ? "İstem ve referans görseller Gemini uygulamana gider; ek ücret yok (ücretsiz hesapta da çalışır, Plus'ta günlük sınır daha yüksek). Çıkan görselde Paylaş → Fırsat Stüdyosu'nu seç; yazılar ve fiyat otomatik basılır."
      : "İstem panoya kopyalanır ve Gemini açılır. Çıkan görsele sağ tıklayıp 'Resmi kopyala' de, sonra burada Ctrl+V'ye bas ya da görseli önizlemeye sürükle.")
    : (s.apiKey ? 'Görsel Gemini API ile otomatik üretilir (görsel başına ücretlendirilir).' : "API anahtarı yok: Ayarlar'dan ekle ya da Gemini uygulamasını seç.");
}
function updateModeHint() {
  setSeg('#modeSeg', state.post.mode);
  $('#modeHint').textContent = state.post.mode === 'full'
    ? 'Yazıları da Gemini çizer. Fiyat değişirse görseli yeniden oluşturman gerekir; harfleri ve rakamları kontrol et.'
    : 'Gemini yalnızca fotoğrafı çizer; ürün adı, fiyat ve taksit yazılarını uygulama hatasız basar. Fiyatı değiştirince görsel anında güncellenir.';
}
function updateBgTools() {
  const p = state.post;
  $('#bgTools').hidden = !p.bg && !p.bgPrev.length;
  $('#btnUndoBg').hidden = !p.bgPrev.length;
  $('#btnClearBg').hidden = !p.bg;
  $('#refineRow').hidden = !(p.bg && p.bgSource === 'ai' && (state.settings.apiKey || webGemini()));
}
function updateWaitNote() {
  const p = state.post;
  const waiting = p.awaiting && !p.bg && Date.now() - p.awaiting < AWAIT_MS;
  $('#waitNote').hidden = !waiting;
  if (waiting) {
    $('#waitNote').textContent = isTouch()
      ? "Gemini'de görsel bekleniyor. Çıkan görselde Paylaş → Fırsat Stüdyosu'nu seç ya da aşağıdan 'Gemini görselini ekle'ye bas."
      : "Gemini'de görsel bekleniyor. Görsele sağ tıklayıp 'Resmi kopyala' de ve burada Ctrl+V'ye bas ya da görseli buraya sürükle.";
  }
}
function primaryState() {
  const p = state.post, s = state.settings;
  if (p.bg) return { label: "WhatsApp'ta paylaş", act: 'share' };
  if (s.engine === 'api') return { label: 'Tek tıkla hazırla', act: 'prepare' };
  if (p.awaiting && Date.now() - p.awaiting < AWAIT_MS) return { label: 'Görseli ekle', act: 'addbg' };
  return { label: webGemini() ? 'Görsel oluştur' : "Gemini'de oluştur", act: 'gemini' };
}
function updateCTA() {
  const ps = primaryState();
  $$('[data-action="primary"] .cta-text').forEach((n) => { n.textContent = ps.label; });
  $$('[data-action="primary"] use').forEach((u) => u.setAttribute('href', ps.act === 'share' ? '#i-share' : ps.act === 'gemini' ? '#i-send' : ps.act === 'addbg' ? '#i-image' : '#i-bolt'));
  updateWaitNote();
}
function updateSources() {
  const g = state.post.grounding;
  const box = $('#sources');
  if (!g || (!g.html && !g.links?.length)) { box.hidden = true; box.replaceChildren(); return; }
  box.hidden = false;
  const kids = [el('span', { text: 'Gemini şu kaynaklara baktı:' })];
  if (g.links?.length) kids.push(el('ul', {}, g.links.map((l) => el('li', {}, el('a', { href: l.uri, target: '_blank', rel: 'noopener' }, l.title || l.uri)))));
  if (g.html) { const f = el('iframe', { sandbox: 'allow-popups allow-popups-to-escape-sandbox', title: 'Google arama önerileri' }); f.srcdoc = g.html; kids.push(f); }
  box.replaceChildren(...kids);
}
// Ayarlar: görsellerin yazıldığı Gemini sohbeti
function renderGeminiChat() {
  const c = state.settings.geminiChat || {};
  const ok = N.isGeminiChatUrl(c.url);
  $('#geminiChatInfo').textContent = ok
    ? `Görseller Gemini'de "${c.ad || N.GEMINI_CHAT_TITLE}" sohbetinde oluşuyor.${c.ad ? '' : ' Sohbetin adı bir sonraki görselde verilecek.'}`
    : `İlk görselde Gemini'de "${N.GEMINI_CHAT_TITLE}" adlı bir sohbet açılır; sonraki bütün görseller oraya yazılır.`;
  $('#btnGeminiChatOpen').hidden = !ok;
  if (ok) $('#btnGeminiChatOpen').href = c.url;
  $('#btnGeminiChatReset').hidden = !ok;
}
// Eklentinin yeni sürümü çıktıysa bilgisayarda bir kez söyle
function extUpdateHint() {
  const s = state.settings;
  if (isTouch() || !N.hasExtension() || N.extAtLeast(N.EXT_LATEST) || s.extHint === N.EXT_LATEST) return;
  s.extHint = N.EXT_LATEST;
  saveSettings();
  toast(`Chrome eklentisinin yeni sürümü var (${N.EXT_LATEST}): Gemini'nin yeni görünümünde görseli kendisi çizer ve hep aynı Gemini sohbetine yazar.`, { timeout: 0, action: { label: 'Güncelle', fn: () => openSettings('reader') } });
}
function updateSetupCard() {
  const card = $('#setupCard'), gizli = !!state.settings.setupDismissed;
  if (card.hidden === gizli) return;
  card.hidden = gizli;
  // Bilgisayarda kart pencere şeridinin başına eklenir; şerit kartı soldan dışarıda bırakmasın
  if (!gizli) $('#editor').scrollLeft = 0;
}

// Görsel üstü etiketler kapalıyken bile kaç tanesinin görselde olduğu görünsün
function updateTagsCount() {
  const box = $('#tagsMore');
  if (!box) return;
  const n = [...box.querySelectorAll('input')].filter((i) => (i.type === 'checkbox' ? i.checked : i.value.trim())).length;
  const c = $('#tagsCount');
  c.hidden = !n;
  c.textContent = `${n} etkin`;
}
function syncForm() {
  const p = state.post;
  $('#fLink').value = p.link;
  $('#fName').value = p.name;
  const priceVal = (sel, n) => {
    const el = $(sel);
    if (el === document.activeElement && (parsePrice(el.value) || null) === (n || null)) return;
    el.value = n ? fmtPrice(n) : '';
  };
  priceVal('#fPrice', p.price);
  priceVal('#fOld', p.old);
  priceVal('#fMarket', p.market);
  const ts = TAKSITS.includes(+p.taksit) ? TAKSITS : [...TAKSITS, +p.taksit].sort((a, b) => a - b);
  fillSelect($('#fTaksit'), ts.map((n) => [n, n ? `${n} taksit` : 'Yok']), p.taksit || 0);
  fillSelect($('#fLabel'), [['auto', 'Otomatik'], ...LABELS.map((l) => [l, l])], p.label || 'auto');
  $('#fMobile').checked = !!p.mobileOnly;
  renderHeadlines();
  $('#fT1').value = p.t1;
  $('#fT2').value = p.t2;
  $('#fUseMe').checked = !!p.useMe;
  $('#fSearch').checked = !!p.search;
  $('#fPill').value = p.pill;
  $('#fPill').placeholder = p.taksit > 1 ? `Peşin Fiyatına ${p.taksit} Taksit!` : 'Örn. Sepette %10 İndirim!';
  $('#fStock').value = p.stock;
  $('#fCallout').value = p.callout;
  $('#fBadges').checked = p.badges !== false;
  $('#fDisc').checked = !!p.discBadge;
  $('#fOldImg').checked = !!p.oldOnImg;
  $('#fMarketImg').checked = p.marketOnImg !== false;
  $('#fStrip').checked = p.mobileStrip !== false;
  $('#fChannel').checked = p.channelMark !== false;
  $('#fChannelField').hidden = !state.settings.channelLogo;
  updateTagsCount();
  $('#fExtra').value = p.extra;
  renderStoreChips();
  renderSceneChips();
  renderThemeSeg();
  renderStyle();
  setSeg('#aspectSeg', p.aspect);
  setSeg('#fitSeg', state.settings.bgFit || 'fit');
  setSeg('#textSizeSeg', state.settings.textSize || 'm');
  updateModeHint();
  updateEngine();
  renderLines();
  renderSuggestions();
  renderProdThumbs();
  updateStamp();
  updateMarket();
  updateAff();
  updateBgTools();
  updateSources();
  updateCTA();
  $('#fillNote').hidden = true;
}

// ---------- Link ve mağaza
function setLink(raw, { silent = false, auto = true } = {}) {
  const p = state.post, s = state.settings;
  const url = String(raw || '').trim();
  const changedLink = url !== p.autoLink;
  p.autoLink = url;
  p.link = url;
  // Ad yoksa ya da önceki linkten geldiyse linkin kendisinden anında çıkar (ağ yok)
  if (url && changedLink && (!p.name || p.nameSrc === 'url' || p.nameSrc === 'ai')) {
    const n = nameFromUrl(url);
    if (n) { p.name = n; p.nameSrc = 'url'; $('#fName').value = n; applyAutoTitles(true); maybeAdaptRecipe(); }
  }
  const id = url ? detectStore(url, s.stores) : null;
  if (id && id !== p.storeId) {
    p.storeId = id;
    if (!p.mobileTouched) p.mobileOnly = !!s.stores[id].mobileOnly;
  }
  if (p.storeId && url) {
    const st = s.stores[p.storeId];
    const conv = convertAffiliate(url, p.storeId, st, s);
    if (conv && conv !== url && affiliateStatus(url, p.storeId, st, s).state !== 'aff') {
      p.link = conv;
      if (!silent) toast(p.storeId === 'amazon' ? 'Amazon linkine ortaklık etiketin eklendi.' : 'Link destekli linke çevrildi.');
    }
  }
  $('#fLink').value = p.link;
  $('#fMobile').checked = p.mobileOnly;
  renderStoreChips();
  updateAff();
  changed();
  if (url && changedLink && auto && (s.apiKey || s.resolverUrl || N.hasExtension())) autoFill();
}
// Link yapıştırılınca bilgileri arka planda tamamla (kullanıcıyı bekletmez)
// Çözücü (mağaza sayfasını okur) ve Gemini aynı anda çalışır; hangisi önce gelirse alanlar onunla dolar
const autoFill = debounce(async () => {
  const p = state.post, s = state.settings;
  if (!p.link) return;
  const link = p.link;
  if ((N.hasExtension() || s.resolverUrl) && p.resolvedLink !== link) state.resolveTask = resolveFromLink();
  if (!s.apiKey || p.filledLink === link) return;
  if (state.fillTask && state.fillLink === link) return;
  // Gemini'ye kısa link yerine ürün sayfasının adresini ve adını verebilmek için çözücüyü kısa bir süre bekle
  if (state.resolveTask) await Promise.race([state.resolveTask, new Promise((r) => setTimeout(r, 4000))]);
  const q = state.post;
  if (q.link !== link || q.filledLink === link || (state.fillTask && state.fillLink === link)) return;
  if (!q.name && closedShortLink(link, q.resolvedLink === link ? q.resolveInfo : null)) { showFillNote(SHOT_HINT(), ''); return; }
  state.fillCtrl?.abort();
  fillFromLink({ quiet: true, auto: true });
}, 150);
// Sunucudan açılmayan kısa linkler (Hepsiburada app.hb.biz otomatik okumaya 403 veriyor)
function closedShortLink(link, info) {
  if (info && !info.error) return !info.urun && info.status >= 400 && !isProductUrl(info.url);
  return !N.hasExtension() && /^https?:\/\/app\.hb\.biz\//i.test(link);
}
const SHOT_HINT = () => state.settings.apiKey
  ? 'Bu kısa linki otomatik okuyamıyorum. En hızlısı: ürün sayfasının ekran görüntüsünü al → Paylaş → Fırsat Stüdyo; ad, fiyat ve eski fiyat oradan dolar. Ya da adı elle yaz.'
  : 'Bu kısa linki otomatik okuyamıyorum. Ürün adını yaz ya da mağaza uygulamasından adıyla birlikte paylaş.';

// ---------- Link çözücü (kısa linki açar, mağaza sayfasından ad, fiyat ve fotoğraf okur)
async function resolveFromLink() {
  const p = state.post, s = state.settings;
  const link = p.link, postId = p.id, t0 = Date.now();
  state.resolveCtrl?.abort();
  const ctrl = new AbortController();
  state.resolveCtrl = ctrl;
  const stale = () => state.resolveCtrl !== ctrl || state.post.id !== postId || state.post.link !== link;
  if ($('#fillNote').dataset.k !== 'busy') showFillNote('Link açılıyor…', 'busy');
  try {
    const useExt = N.hasExtension();
    const r = useExt ? await N.extRead(link, { signal: ctrl.signal }) : await R.resolveLink(s.resolverUrl, link, { signal: ctrl.signal, timeout: 20000 });
    if (stale()) return;
    p.resolvedLink = link;
    p.resolveInfo = { url: r.url || '', status: r.status || 0, urun: !!r.urun };
    if (isProductUrl(r.url)) p.finalUrl = r.url;
    if (!useExt && (r.surum || 1) < R.SCRIPT_VERSION && !state.resolverOldWarned) {
      state.resolverOldWarned = true;
      toast('Link çözücü kodun eski. Ayarlar → Link çözücü → Kurulum\'dan yeni (tek satırlık) kodu kopyalayıp Apps Script\'te güncelle.', { kind: 'err', timeout: 10000, action: { label: 'Aç', fn: () => openSettings('resolver') } });
    }
    const got = applyResolved(r);
    if (!got.length && !state.fillTask) showFillNote(closedShortLink(link, p.resolveInfo) && !p.name ? SHOT_HINT() : `Link çözücü ürünü okuyamadı (${resolveSummary(p.resolveInfo)}).`, '');
    const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
    if (got.length && !state.fillTask) {
      showFillNote([got.length === 1 && got[0].startsWith('Ad (linkten)')
        ? `Ürün adı linkten çıkarıldı; mağaza sayfası okunamadı (${resolveSummary(p.resolveInfo)}). Fiyatı yaz.`
        : `${got.join(', ')} mağaza sayfasından alındı (${secs} sn). Fiyatı kontrol et.`, ...got.notes].join(' '), 'ok');
    } else if (got.notes.length) state.pendingNotes = { link, notes: got.notes }; // Gemini doldururken: notu o gösterir
    if (r.image && !r.blocked && !LOGO_RE.test(r.image) && (r.urun || isProductUrl(r.url)) && !p.prod.length) {
      const blob = useExt ? await N.extImage(r.image, { signal: ctrl.signal }) : await R.fetchImageVia(s.resolverUrl, r.image, { signal: ctrl.signal });
      if (!stale() && !state.post.prod.length) await addProductImages([blob], { silent: true });
    }
  } catch (e) {
    if (e?.code === 'cancelled' || stale()) return;
    console.warn('Link çözücü:', e?.message || e);
    p.resolveInfo = { error: e?.message || String(e) };
    if (!state.fillTask) showFillNote(`Link çözücü: ${e?.message || e}`, '');
    if (e instanceof R.ResolverError && ['key', 'access', 'adres', 'network'].includes(e?.code) && !state.resolverWarned) {
      state.resolverWarned = true;
      toast(e.message, { kind: 'err', timeout: 9000 });
    }
  } finally {
    if (state.resolveCtrl === ctrl) state.resolveCtrl = null;
  }
}
const LOGO_RE = /logo|favicon|sprite|placeholder|default[-_.]|no[-_]?image|og[-_]?image|share[-_]?image|social|apple-touch|icon[-_.]|\/static\/(img|images|assets)\//i;
function resolveSummary(info) {
  if (!info) return '';
  if (info.error) return info.error;
  let host = '';
  try { host = new URL(info.url).hostname.replace(/^www\./, ''); } catch { /* yok */ }
  return `son adres ${host || '?'}${info.status ? `, durum ${info.status}` : ''}`;
}
// Okuyucunun Gemini doldururken çıkan notları (aynı link için)
function takePendingNotes() {
  const n = state.pendingNotes;
  state.pendingNotes = null;
  return n && n.link === state.post.link ? n.notes : [];
}
// Şüpheli eski fiyat yazılmaz; kullanıcıya ne bulunduğu ve neden eklenmediği söylenir
function oldPriceWarning(op, c) {
  return c.why === 'fiyat-yok'
    ? `Sayfada eski fiyat ${fmtPrice(op)} TL görünüyor ama güncel fiyat okunamadı; ikisini de kontrol edip elle yaz.`
    : `Sayfada eski fiyat olarak ${fmtPrice(op)} TL okundu ama bu %${c.pct} indirim demek; yanlış okunmuş olabileceği için eklenmedi. Doğruysa Eski fiyat'a elle yaz.`;
}
function applyResolved(r) {
  const p = state.post, s = state.settings;
  const got = [];
  const isProduct = r.urun || isProductUrl(r.url);
  if (!p.storeId && r.url) {
    const id = detectStore(r.url, s.stores);
    if (id) { p.storeId = id; if (!p.mobileTouched) p.mobileOnly = !!s.stores[id].mobileOnly; renderStoreChips(); updateAff(); }
  }
  const canName = !p.name || ['', 'url', 'ai'].includes(p.nameSrc || '');
  const title = r.blocked || !isProduct ? '' : cleanPageTitle(r.title);
  if (canName && title) {
    p.name = title; p.nameSrc = 'page'; got.push('ad');
    if (p.titlesAuto) applyAutoTitles(true);
  } else if (!p.name && r.url) {
    const n = nameFromUrl(r.url);
    if (n) { p.name = n; p.nameSrc = 'url'; got.push('ad (linkten)'); if (p.titlesAuto) applyAutoTitles(true); }
  }
  const tryCur = isProduct && (!r.currency || /^(TRY|TL)$/i.test(r.currency));
  const pr = tryCur && !r.blocked ? parsePrice(r.price) : null;
  if (pr && (!p.price || p.priceSrc === 'ai')) { p.price = pr; p.priceSrc = 'page'; got.push('fiyat'); }
  const op = tryCur && !r.blocked ? parsePrice(r.old) : null;
  got.notes = [];
  if (op && !p.old) {
    const c = checkOldPrice(p.price, op);
    if (c.ok) { p.old = op; got.push('eski fiyat'); } else if (c.why !== 'dusuk') got.notes.push(oldPriceWarning(op, c));
  }
  if (got.length) { syncForm(); maybeAdaptRecipe(); changed(); got[0] = got[0].charAt(0).toUpperCase() + got[0].slice(1); }
  return got;
}
async function pasteLink() {
  let t = '';
  try { t = await navigator.clipboard.readText(); } catch {
    $('#fLink').focus();
    toast('Panoya erişilemedi: kutuya uzun basıp Yapıştır\'ı seç.');
    return;
  }
  const url = extractUrl(t) || t.trim();
  if (!url) { toast('Panoda link yok.'); return; }
  setLink(url);
  const hint = cleanShareText(t, url);
  if (hint && (!state.post.name || state.post.nameSrc === 'url')) { state.post.name = hint; state.post.nameSrc = 'share'; applyAutoTitles(true); $('#fName').value = hint; changed(); }
}
function applyAutoTitles(force = false) {
  const p = state.post;
  if (!force && !p.titlesAuto) return;
  const [a, b] = splitTitle(p.name);
  p.t1 = a; p.t2 = b; p.titlesAuto = true;
  $('#fT1').value = a; $('#fT2').value = b;
}
function maybeAdaptRecipe() {
  const p = state.post;
  const kind = kindOf();
  if (p.scene !== 'auto' || p.bg || p.recipeTouched || p.awaiting || kind === p.recipeKind) return;
  const keep = { ...p.recipe };
  delete keep.scene; delete keep.pose;
  p.recipe = pickRecipe({ scene: 'auto', kind, recent: state.settings.recent, keep, gender: state.settings.personGender });
  p.recipeKind = kind;
  renderStyle();
}
const adaptSoon = debounce(maybeAdaptRecipe, 700);
function consumeRecipe() {
  const s = state.settings, p = state.post;
  const sig = JSON.stringify(p.recipe);
  s.recent = [p.recipe, ...s.recent.filter((r) => JSON.stringify(r) !== sig)].slice(0, 12);
  s.lastTheme = p.theme;
  saveSettings();
}

// ---------- Görseller (ürün, arka plan)
async function addProductImages(files, { silent = false } = {}) {
  const list = [...files].filter(isImageFile).slice(0, 8);
  for (const f of list) {
    let blob = f;
    try { blob = await normalizeImage(f, { max: 1600, keepAlpha: /png|webp/.test(f.type) }); } catch { /* olduğu gibi */ }
    state.post.prod.push({ id: uid(), blob });
  }
  state.post.prod = state.post.prod.slice(-6);
  renderProdThumbs();
  changed();
  if (!silent && list.length) toast(list.length > 1 ? `${list.length} ürün görseli eklendi.` : 'Ürün görseli eklendi.');
}
async function setBg(fileOrBlob, source = 'own') {
  const p = state.post;
  let blob = fileOrBlob;
  try { blob = await normalizeImage(fileOrBlob, { max: 2048, type: 'image/jpeg', quality: 0.92 }); } catch { /* olduğu gibi */ }
  if (p.bg) p.bgPrev = [p.bg, ...p.bgPrev].slice(0, 4);
  p.bg = blob;
  p.bgSource = source;
  p.awaiting = 0;
  p.bgSig = imageSig(p);
  saveDraft();
  updateBgTools();
  await renderNow();
  showPane('preview');
  flash();
  saveHistory().catch(() => {});
}
const needsName = (p) => !p.name || p.nameSrc === 'url';
function chooseImageUse(blob) {
  const dlg = $('#dlgImg');
  state.pendingImg = blob;
  dlg.querySelector('[data-choice="shot"]').hidden = !state.settings.apiKey;
  revokeUrls('choice');
  $('#imgChoicePrev').src = objUrl('choice', blob);
  dlg.showModal();
}

// ---------- Gemini uygulaması akışı (Plus)
function handoff({ photos = true } = {}) {
  const p = state.post, s = state.settings, store = curStore();
  const r = ensureRecipe();
  const hasMe = photos && r.scene === 'pose' && p.useMe && s.person.length > 0;
  const files = [];
  const ext = (b) => (/png/.test(b.type) ? 'png' : /webp/.test(b.type) ? 'webp' : 'jpg');
  const prod = photos ? p.prod.slice(0, 6) : [];
  prod.forEach((x, i) => files.push(new File([x.blob], `urun-${i + 1}.${ext(x.blob)}`, { type: x.blob.type || 'image/jpeg' })));
  if (hasMe) s.person.slice(0, 3).forEach((b, i) => files.push(new File([b], `ben-${i + 1}.${ext(b)}`, { type: b.type || 'image/jpeg' })));
  const hasLogo = photos && p.mode === 'full' && !!store?.logoSquare;
  if (hasLogo) files.push(new File([store.logoSquare], `logo.${ext(store.logoSquare)}`, { type: store.logoSquare.type || 'image/png' }));
  // Fotoğraf gitmiyorsa Gemini ürünü webde bulsun
  const prompt = buildImagePrompt({ post: p, store, settings: s, recipe: r, scene: r.scene, hasMe, prodCount: prod.length, useSearch: (p.search || !photos) && !prod.length, hasLogo, hasStyle: false, target: 'app', channelMark: !!s.channelLogo && p.channelMark !== false });
  return { files, prompt, hasMe };
}
// Bilgisayarda eklenti varsa görsel, kullanıcının kendi Gemini hesabıyla ayrı bir sekmede arka planda üretilir
const webGemini = () => !isTouch() && N.extCanGemini() && state.settings.webGemini !== 'off' && state.settings.engine === 'app';
async function generateWeb({ refine = '' } = {}) {
  const p = state.post, s = state.settings;
  if (state.webJob) { toast('Gemini zaten bir görsel çiziyor.'); return false; }
  let files, prompt;
  if (refine) {
    if (!p.bg) { toast('Düzeltilecek görsel yok.'); return false; }
    const r = ensureRecipe();
    const hasMe = r.scene === 'pose' && p.useMe && s.person.length > 0;
    files = [new File([p.bg], 'duzenlenecek.jpg', { type: p.bg.type || 'image/jpeg' })];
    if (hasMe) s.person.slice(0, 2).forEach((b, i) => files.push(new File([b], `ben-${i + 1}.jpg`, { type: b.type || 'image/jpeg' })));
    prompt = ['The FIRST attached image is the image to edit.', hasMe ? 'The other attached photos show the same man; keep his identity.' : '', buildRefinePrompt({ instruction: refine, mode: p.mode, hasMe })].filter(Boolean).join('\n');
  } else {
    ({ files, prompt } = handoff({ photos: true }));
  }
  // Referansları küçült: Gemini'ye daha hızlı yüklenir
  const small = await Promise.all(files.map(async (f) => {
    try {
      const alpha = /png/.test(f.type);
      const b = await normalizeImage(f, { max: 1536, keepAlpha: alpha });
      return new File([b], f.name.replace(/\.\w+$/, /png/.test(b.type) ? '.png' : '.jpg'), { type: b.type || 'image/jpeg' });
    } catch { return f; }
  }));
  const id = `gw-${Date.now().toString(36)}`;
  state.webJob = { id, refine: !!refine };
  p.webJob = id;
  saveDraft();
  busy(1);
  showGen(refine ? 'Gemini düzeltmeyi uyguluyor… (arka planda, Gemini hesabınla)' : 'Gemini görseli çiziyor… (arka planda, Gemini hesabınla; genelde 20–60 sn)', true);
  try {
    await N.extGeminiStart({ id, prompt, files: small, sohbet: s.geminiChat });
    if (!refine) consumeRecipe();
    return true;
  } catch (e) {
    endWebJob();
    toast(`Gemini başlatılamadı: ${e.message}`, { kind: 'err', timeout: 12000, action: { label: "Gemini'yi elle aç", fn: () => shareToGemini() } });
    return false;
  }
}
function endWebJob({ keepLate = false } = {}) {
  const job = state.webJob;
  if (!job) return;
  state.webJob = null;
  state.webLate = keepLate ? job.id : null;
  if (!keepLate && state.post.webJob) { state.post.webJob = null; saveDraft(); }
  hideGen();
  busy(-1);
}
async function receiveWebImage(id, blob) {
  if (!blob || ![state.webJob?.id, state.webLate, state.post.webJob].includes(id)) return;
  const refine = !!state.webJob?.refine;
  endWebJob();
  state.webLate = null;
  state.post.webJob = null;
  await setBg(blob, 'ai');
  N.extGeminiAck(id);
  toast(refine ? 'Düzeltme uygulandı.' : 'Görsel hazır.');
}
function onWebEvent(d) {
  const job = state.webJob;
  if (d.olay === 'gemini-sonuc') { receiveWebImage(d.id, N.b64Blob(d.b64, d.mime)); return; }
  // Görsellerin yazıldığı tek Gemini sohbeti: uygulamada da sakla (eklenti yeniden kurulsa da aynı sohbete yazılır)
  if (d.olay === 'gemini-sohbet') {
    if (!N.isGeminiChatUrl(d.url)) return;
    const c = state.settings.geminiChat || {};
    const ad = d.ad === N.GEMINI_CHAT_TITLE ? d.ad : (c.url === d.url ? c.ad || '' : '');
    if (c.url !== d.url || c.ad !== ad) { state.settings.geminiChat = { url: d.url, ad }; saveSettings(); renderGeminiChat(); }
    return;
  }
  if (!job || d.id !== job.id) return;
  if (d.olay === 'gemini-ilerleme') { if (d.metin) showGen(d.metin, true); return; }
  if (d.olay !== 'gemini-hata') return;
  const manual = !['iptal', 'kapandi', 'giris'].includes(d.kod);
  // Takıldığı yerde Gemini sekmesi açık kalır; kullanıcı orada tamamlarsa görsel yine buraya gelir
  endWebJob({ keepLate: manual });
  if (d.kod === 'iptal') { toast(d.metin || 'Durduruldu.'); return; }
  // Gemini sayfası değişince eski eklenti takılabilir: yenisi varsa söyle
  const eski = N.hasExtension() && !N.extAtLeast(N.EXT_LATEST) ? ` Eklentinin yeni sürümü (${N.EXT_LATEST}) var: Ayarlar → Kurulum'dan güncelle.` : '';
  const msg = (d.kod === 'giris' || d.kod === 'kapandi' ? d.metin
    : `${d.metin} Gemini sekmesi açık: orada tamamlarsan görsel kendiliğinden buraya gelir.`) + eski;
  toast(msg, { kind: 'err', timeout: 0, action: d.teshis ? { label: 'Teşhisi kopyala', fn: () => copyText(JSON.stringify({ kod: d.kod, ...d.teshis }, null, 1)).then(() => toast('Teşhis kopyalandı; bana gönderebilirsin.')) } : null });
}
async function resumeWebJob() {
  // Sayfa yenilendiyse yarım kalan işin görseli eklentide bekliyor olabilir
  const id = state.post.webJob;
  if (!id || !N.extCanGemini()) return;
  try { const blob = await N.extGeminiResult(id); if (blob) { state.webLate = id; await receiveWebImage(id, blob); } } catch { /* yok */ }
}
async function sendToGemini() {
  const p = state.post, s = state.settings;
  if (!p.name && !p.t1) {
    if (p.link && s.apiKey) {
      const ok = await fillFromLink();
      if (ok) toast("Bilgiler dolduruldu. Şimdi Gemini'de görsel oluştur'a bas.", { timeout: 7000 });
      return;
    }
    toast('Önce ürün adını yaz.');
    showPane('edit');
    $('#fName').focus();
    return;
  }
  if (!p.t1 && !p.t2) applyAutoTitles(true);
  if (webGemini()) { await generateWeb(); return; }
  // Telefonda Gemini uygulaması fotoğrafla birlikte gelen yazıyı almıyor: önce nasıl gönderileceğini sor
  if (isTouch() && navigator.share && handoff().files.length && !s.handoffChoice) { askHandoff(); return; }
  await shareToGemini({ photos: s.handoffChoice !== 'text' });
}
function askHandoff() {
  const dlg = $('#dlgHandoff');
  $('#hoCount').textContent = String(handoff().files.length);
  $('#hoRemember').checked = false;
  dlg.onclick = async (e) => {
    const b = e.target.closest('[data-ho]');
    if (!b) return;
    dlg.close();
    if (b.dataset.ho === 'cancel') return;
    if ($('#hoRemember').checked) { state.settings.handoffChoice = b.dataset.ho; saveSettings(); }
    await shareToGemini({ photos: b.dataset.ho === 'photos' });
  };
  dlg.showModal();
}
async function shareToGemini({ photos = true } = {}) {
  const p = state.post;
  const { files, prompt } = handoff({ photos });
  await copyText(prompt);
  p.awaiting = Date.now();
  consumeRecipe();
  saveDraft();
  updateCTA();
  if (isTouch() && navigator.share) {
    try {
      const ok = await shareFiles({ files, text: prompt });
      if (ok) {
        toast(files.length
          ? "Gemini'de yazı kutusuna dokun, pano önerisine bas (ya da uzun bas → Yapıştır) ve gönder. Görsel çıkınca Paylaş → Fırsat Stüdyosu."
          : "Gemini'de gönder'e bas. Görsel çıkınca Paylaş → Fırsat Stüdyosu.", { timeout: 12000 });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') { toast('Paylaşım kapatıldı. İstem panoda; Gemini\'ye yapıştırabilirsin.'); return; }
      console.warn(e);
    }
  }
  window.open('https://gemini.google.com/app', '_blank', 'noopener');
  toast(files.length
    ? `İstem kopyalandı. Gemini'ye yapıştır ve ${files.length} referans görseli ekle.`
    : "İstem kopyalandı. Gemini'ye yapıştırıp gönder.", { timeout: 12000, action: files.length ? { label: 'Referansları indir', fn: downloadRefs } : null });
}
function downloadRefs() {
  const { files } = handoff();
  if (!files.length) { toast('İndirilecek referans görsel yok.'); return; }
  files.forEach((f, i) => setTimeout(() => downloadBlob(f, f.name), i * 350));
}
async function copyPrompt() {
  const p = state.post;
  if (!p.name && !p.t1) { toast('Önce ürün adını yaz.'); return; }
  const { prompt } = handoff();
  await copyText(prompt);
  toast("İstem kopyalandı.", { action: { label: "Gemini'yi aç", fn: () => window.open('https://gemini.google.com/app', '_blank', 'noopener') }, timeout: 8000 });
}

// ---------- Gemini API akışı (isteğe bağlı)
async function toInline(blob, { alpha = false } = {}) {
  let b = blob;
  try { b = await normalizeImage(blob, { max: 1536, keepAlpha: alpha }); } catch { /* olduğu gibi */ }
  return { mime: b.type || 'image/jpeg', b64: await blobToBase64(b) };
}
async function generateImageApi({ refine = '', nested = false } = {}) {
  const p = state.post, s = state.settings, store = curStore();
  if (!s.apiKey) { needKey('Otomatik görsel için Gemini API anahtarı gerekiyor.'); return false; }
  if (!refine && !p.name && !p.t1) { toast('Önce ürün adını yaz.'); return false; }
  const r = ensureRecipe();
  const hasMe = r.scene === 'pose' && p.useMe && s.person.length > 0;
  const refs = [];
  if (refine) {
    if (!p.bg) { toast('Düzeltilecek görsel yok.'); return false; }
    refs.push({ label: 'Image to edit:', blob: p.bg });
    if (hasMe) s.person.slice(0, 2).forEach((b, i) => refs.push({ label: `Character reference photo ${i + 1} (keep this identity):`, blob: b }));
  } else {
    p.prod.slice(0, 6).forEach((x, i) => refs.push({ label: `Product reference image ${i + 1}:`, blob: x.blob }));
    if (hasMe) s.person.slice(0, 4).forEach((b, i) => refs.push({ label: `Character reference photo ${i + 1} — the man to depict:`, blob: b }));
    if (p.mode === 'full' && store?.logoSquare) refs.push({ label: 'Store logo (use it unchanged in the top-left badge):', blob: store.logoSquare, alpha: true });
    if (s.style) refs.push({ label: 'Style reference (color grading only):', blob: s.style });
  }
  const useSearch = !refine && p.search && p.prod.length === 0;
  const prompt = refine
    ? buildRefinePrompt({ instruction: refine, mode: p.mode, hasMe })
    : buildImagePrompt({ post: p, store, settings: s, recipe: r, scene: r.scene, hasMe, prodCount: Math.min(6, p.prod.length), useSearch, hasLogo: p.mode === 'full' && !!store?.logoSquare, hasStyle: !!s.style, target: 'api', channelMark: !!s.channelLogo && p.channelMark !== false });
  const ctrl = new AbortController();
  state.abort = ctrl;
  if (!nested) busy(1);
  showGen(refine ? 'Gemini düzeltmeyi uyguluyor…' : 'Gemini görseli çiziyor… (genelde 15–45 sn)', true);
  try {
    const inline = await Promise.all(refs.map(async (x) => ({ label: x.label, ...(await toInline(x.blob, { alpha: !!x.alpha })) })));
    const res = await G.generateImage({ key: s.apiKey, model: s.imageModel || G.IMAGE_FALLBACKS[0], prompt, refs: inline, aspect: p.aspect, size: s.imageSize, search: useSearch, signal: ctrl.signal, onStatus: (t) => showGen(t, true) });
    let blob = res.blob;
    try { blob = await normalizeImage(res.blob, { max: 2048, type: 'image/jpeg', quality: 0.92 }); } catch { /* olduğu gibi */ }
    if (p.bg) p.bgPrev = [p.bg, ...p.bgPrev].slice(0, 4);
    p.bg = blob; p.bgSource = 'ai'; p.awaiting = 0; p.bgSig = imageSig(p); p.grounding = res.grounding;
    if (!refine) consumeRecipe();
    saveDraft();
    updateSources();
    updateBgTools();
    await renderNow();
    if (!nested) { showPane('preview'); flash(); toast(refine ? 'Düzeltme uygulandı.' : 'Görsel hazır.'); saveHistory().catch(() => {}); }
    return true;
  } catch (e) {
    if (e?.code !== 'cancelled') showError(e);
    return false;
  } finally {
    hideGen();
    state.abort = null;
    if (!nested) busy(-1);
  }
}
async function prepareApi() {
  const p = state.post, s = state.settings;
  if (!p.link && !p.name) { toast('Önce linki yapıştır ya da ürün adını yaz.'); showPane('edit'); $('#fLink').focus(); return; }
  if (state.busy) return;
  busy(1);
  try {
    if (s.apiKey && p.link && p.filledLink !== p.link && (!p.name || p.nameSrc === 'url' || !p.price || state.fillTask)) { showGen('Ürün bilgileri okunuyor…', true); await fillFromLink({ quiet: true }); }
    if (!p.name && !p.t1) { toast('Ürün adı bulunamadı. Adı yazıp tekrar dene.', { kind: 'err' }); showPane('edit'); $('#fName').focus(); return; }
    if (!p.t1 && !p.t2) applyAutoTitles(true);
    if (s.apiKey && (!p.bg || (p.bgSource === 'ai' && p.bgSig !== imageSig(p)))) await generateImageApi({ nested: true });
    await renderNow();
    await saveHistory();
    showPane('preview');
    flash();
    if (s.apiKey) toast('Paylaşım hazır.');
    else needKey('Paylaşım şablon görselle hazır. Fotoğraflı görsel için API anahtarı ekle ya da Gemini uygulamasını seç.');
  } catch (e) {
    showError(e);
  } finally {
    hideGen();
    busy(-1);
  }
}

function showFillNote(text, kind = '') {
  const n = $('#fillNote');
  n.hidden = !text;
  n.dataset.k = kind;
  n.textContent = text || '';
}
function applyExtraction(d, source, { auto = false, ms = 0 } = {}) {
  const p = state.post;
  const notes = [];
  const num = (v) => { const n = typeof v === 'number' ? v : parsePrice(v); return n && n > 0 ? n : null; };
  const name = str(d.urun_adi);
  if (name && (!auto || !p.name || ['url', 'ai', ''].includes(p.nameSrc || ''))) {
    const was = p.name;
    p.name = name; p.nameSrc = 'ai';
    if (p.titlesAuto && was !== name) applyAutoTitles(true);
  }
  const cat = str(d.kategori);
  if (cat) p.category = cat;
  const t1 = str(d.gorsel_baslik_1), t2 = str(d.gorsel_baslik_2);
  const keepTitles = auto && p.nameSrc === 'user'; // kendi yazdığı ada göre bölünmüş başlıkları koru
  if ((t1 || t2) && !keepTitles && (p.titlesAuto || (!p.t1 && !p.t2))) { p.t1 = t1 || p.t1; p.t2 = t2 || p.t2; p.titlesAuto = false; }
  else if (name && p.titlesAuto && !keepTitles) applyAutoTitles(true);
  const trust = source === 'shot';
  const np = num(d.guncel_fiyat), op = num(d.eski_fiyat), tk = num(d.taksit);
  if (np) {
    if (!p.price || trust) { p.price = np; p.priceSrc = trust ? 'shot' : 'ai'; }
    else if (p.priceSrc === 'user' && Math.abs(np - p.price) / p.price > 0.01) notes.push(`Sayfada ${fmtPrice(np)} TL görünüyor; senin yazdığın ${fmtPrice(p.price)} TL korundu.`);
  }
  if (op && (!p.old || trust)) {
    const c = checkOldPrice(p.price, op);
    if (c.ok) p.old = op; else if (c.why !== 'dusuk') notes.push(oldPriceWarning(op, c));
  }
  if (tk && tk > 1 && tk <= 36 && (!p.taksit || trust)) p.taksit = Math.round(tk);
  if (str(d.gorunum)) p.appearance = str(d.gorunum);
  const sugg = Array.isArray(d.yorumlar) ? d.yorumlar.map(str).filter(Boolean).slice(0, 5) : [];
  if (sugg.length) state.suggestions = sugg;
  syncForm();
  maybeAdaptRecipe();
  changed();
  const took = ms ? ` (${Math.max(1, Math.round(ms / 1000))} sn)` : '';
  showFillNote([`${source === 'shot' ? 'Bilgiler ekran görüntüsünden dolduruldu' : 'Bilgiler linkten dolduruldu'}${took}.`, 'Fiyatları kontrol et.', ...notes, ...takePendingNotes()].join(' '), 'ok');
}
const extractAccept = (res) => {
  const d = G.parseJSONLoose(res.text);
  return d && typeof d === 'object' && !Array.isArray(d) && !d.hata && (str(d.urun_adi) || d.guncel_fiyat) ? d : null;
};
function fillFromLink(opts) {
  if (state.fillTask && state.fillLink === state.post.link) return state.fillTask;
  state.fillCtrl?.abort();
  const task = runFillFromLink(opts).finally(() => { if (state.fillTask === task) { state.fillTask = null; state.fillLink = ''; } });
  state.fillTask = task;
  state.fillLink = state.post.link;
  return task;
}
async function runFillFromLink({ quiet = false, auto = false } = {}) {
  const p = state.post, s = state.settings, st = curStore();
  if (!s.apiKey) { needKey('Linkten doldurmak için ücretsiz Gemini API anahtarı ekle.'); return false; }
  if (!p.link && !p.name) { toast('Önce linki yapıştır.'); $('#fLink').focus(); return false; }
  const btn = $('#btnFillLink');
  const ctrl = new AbortController();
  const t0 = Date.now();
  const postId = p.id, link = p.link;
  const stale = () => state.fillCtrl !== ctrl || state.post.id !== postId || state.post.link !== link;
  state.fillCtrl = ctrl;
  btn.dataset.cancel = '1';
  btn.querySelector('span').textContent = 'Vazgeç';
  showFillNote(auto ? 'Gemini ürün bilgilerini getiriyor… İstersen bu sırada fiyatı yaz.' : 'Gemini ürün bilgilerini getiriyor…', 'busy');
  const status = (t) => { showFillNote(t, 'busy'); if (!$('#genStatus').hidden) $('#genText').textContent = t; };
  try {
    const res = await G.generateText({
      key: s.apiKey, model: s.textModel, signal: ctrl.signal, budget: 25000, timeout: 20000, parallel: 3,
      parts: [{ text: buildExtractPrompt({ url: p.finalUrl && p.resolvedLink === p.link ? p.finalUrl : p.link, hint: p.name, storeName: st?.name }) }],
      tools: p.link ? [{ url_context: {} }, { google_search: {} }] : [{ google_search: {} }],
      requireUrl: !!p.link && (!p.name || p.nameSrc === 'url'),
      accept: extractAccept,
      onStatus: status,
    });
    if (stale()) return false; // bu arada link ya da paylaşım değişti
    p.filledLink = link;
    applyExtraction(res.data, 'link', { auto, ms: Date.now() - t0 });
    if (res.grounding) { p.grounding = res.grounding; updateSources(); }
    return true;
  } catch (e) {
    if (stale()) return false;
    const code = e?.code;
    if (code === 'cancelled') { showFillNote('Vazgeçildi.', ''); return false; }
    const why = ['unreadable', 'parse'].includes(code) ? 'Gemini bu sayfayı okuyamadı (mağaza otomatik okumaya kapalı olabilir).'
      : ['billing', 'rate'].includes(code) ? "Gemini'nin ücretsiz kotası şu an dolu."
        : code === 'timeout' ? `Gemini ${Math.round((Date.now() - t0) / 1000)} sn içinde yanıt vermedi.` : e.message;
    const rinfo = s.resolverUrl && p.resolveInfo ? ` Link çözücü: ${resolveSummary(p.resolveInfo)}.` : '';
    if (p.nameSrc === 'url' || p.nameSrc === 'share' || p.nameSrc === 'page') {
      // Ad zaten var: hata gibi değil, bilgi notu gibi göster
      const ek = takePendingNotes();
      showFillNote(p.priceSrc === 'page'
        ? [`${why} Ürün adı ve fiyat${p.old ? 'lar' : ''} mağaza sayfasından alındı; fiyatları kontrol et.`, ...ek].join(' ')
        : [`${why} Ürün adı ${p.nameSrc === 'url' ? 'linkten' : p.nameSrc === 'page' ? 'mağaza sayfasından' : 'paylaşımdan'} alındı; fiyatı yazıp devam edebilirsin.`, ...ek].join(' '), '');
    } else {
      showFillNote(`${why}${rinfo} Ürün adını elle yaz ya da ürün sayfasının ekran görüntüsüyle "Ekran görüntüsünden doldur"u kullan.`, 'err');
    }
    if (!quiet && ['auth', 'model'].includes(e?.code)) showError(e);
    return false;
  } finally {
    if (state.fillCtrl === ctrl) {
      state.fillCtrl = null;
      delete btn.dataset.cancel;
      btn.querySelector('span').textContent = 'Linkten doldur';
    }
  }
}
async function fillFromShot(file) {
  const p = state.post, s = state.settings, st = curStore();
  if (!s.apiKey) { needKey('Ekran görüntüsünden doldurmak için ücretsiz Gemini API anahtarı ekle.'); return; }
  const btn = $('#btnFillShot');
  btn.setAttribute('aria-busy', 'true');
  const t0 = Date.now();
  showFillNote('Gemini ekran görüntüsünü okuyor…', 'busy');
  try {
    const img = await toInline(file);
    const res = await G.generateText({
      key: s.apiKey, model: s.textModel,
      parts: [{ text: buildExtractPrompt({ shot: true, url: p.link, hint: p.name, storeName: st?.name }) }, { inline_data: { mime_type: img.mime, data: img.b64 } }],
      budget: 25000, timeout: 20000, parallel: 2,
      accept: (r) => { const d = G.parseJSONLoose(r.text); return d && typeof d === 'object' && !Array.isArray(d) && !d.hata ? d : null; },
      onStatus: (t) => showFillNote(t, 'busy'),
    });
    applyExtraction(res.data, 'shot', { ms: Date.now() - t0 });
  } catch (e) {
    showFillNote(e?.code === 'unreadable' ? 'Ekran görüntüsünden bilgi okunamadı. Ürün adı ve fiyatın göründüğü bir görüntü dene.' : e.message, 'err');
    if (e?.code !== 'unreadable') showError(e);
  } finally {
    btn.setAttribute('aria-busy', 'false');
  }
}
// Kullanıcının hesabında görünen en yeni "lite" model + bilinen hızlı takma ad
function fastModels() {
  const list = state.settings.models?.text || [];
  const lite = list.find((m) => /flash-lite/.test(m.id) && !/preview|exp/.test(m.id)) || list.find((m) => /flash-lite/.test(m.id));
  return [lite?.id, 'gemini-flash-lite-latest'].filter(Boolean);
}
async function suggestComments() {
  const p = state.post, s = state.settings;
  if (!s.apiKey) { needKey('Yorum önerisi için ücretsiz Gemini API anahtarı ekle.'); return; }
  if (!p.name && !p.t1) { toast('Önce ürün adını yaz.'); return; }
  const btn = $('#btnSuggest');
  btn.setAttribute('aria-busy', 'true');
  try {
    const res = await G.generateText({
      key: s.apiKey, model: s.textModel, budget: 30000, timeout: 25000, parallel: 3, prefer: fastModels(),
      parts: [{ text: buildCommentsPrompt({ post: p, storeName: curStore()?.name, pct: discount(p.price, p.old) }) }],
      accept: (r) => { const a = G.parseJSONLoose(r.text); return Array.isArray(a) && a.some((x) => str(x)) ? a : null; },
    });
    state.suggestions = res.data.map(str).filter(Boolean).slice(0, 6);
    renderSuggestions();
    if (!state.suggestions.length) toast('Öneri alınamadı, tekrar dene.');
  } catch (e) { showError(e); } finally { btn.setAttribute('aria-busy', 'false'); }
}
async function aiTitles() {
  const p = state.post, s = state.settings;
  if (!p.name) { toast('Önce ürün adını yaz.'); return; }
  if (!s.apiKey) { applyAutoTitles(true); changed(); toast('Başlıklar kuralla kısaltıldı. Daha iyi sonuç için API anahtarı ekleyebilirsin.'); return; }
  const btn = $('#btnTitles');
  btn.setAttribute('aria-busy', 'true');
  try {
    const res = await G.generateText({
      key: s.apiKey, model: s.textModel, budget: 30000, timeout: 25000, parallel: 3, prefer: fastModels(),
      parts: [{ text: buildTitlesPrompt(p.name) }],
      accept: (r) => { const o = G.parseJSONLoose(r.text); return o && (str(o.gorsel_baslik_1) || str(o.gorsel_baslik_2)) ? o : null; },
    });
    const d = res.data || {};
    const a = str(d.gorsel_baslik_1), b = str(d.gorsel_baslik_2);
    if (!a && !b) throw new G.GeminiError('parse', 'Başlık üretilemedi, tekrar dene.');
    p.t1 = a || p.t1; p.t2 = b || p.t2; p.titlesAuto = false;
    $('#fT1').value = p.t1; $('#fT2').value = p.t2;
    changed();
  } catch (e) { showError(e); } finally { btn.setAttribute('aria-busy', 'false'); }
}

// ---------- Paylaşım
async function shareWA() {
  if (!hasContent()) { toast('Önce ürün bilgilerini gir.'); return; }
  const text = captionFor('wa');
  const blob = await exportBlob();
  const file = new File([blob], fileName(), { type: blob.type });
  try {
    await shareToWA(file, text, blob);
    saveHistory({ sharedAt: Date.now() }).catch(() => {});
  } catch (e) { if (e?.name !== 'AbortError') showError(e); }
}
// Windows ve Mac'in paylaşım menüsü WhatsApp'a yalnızca görseli geçirir, metni düşürür.
// Bu yüzden Android dışında metni önce panoya koyup nereye yapıştırılacağını söyleriz.
const shareDropsText = () => !/Android/i.test(navigator.userAgent);
function pasteHint() {
  if (isTouch()) return 'açıklama kutusuna basılı tutup Yapıştır de';
  return `açıklama kutusuna ${/Mac/i.test(navigator.platform) ? 'Cmd+V' : 'Ctrl+V'} ile yapıştır`;
}
// Bilgisayarda eklenti varsa WhatsApp Web'e gönderir (ayarlardan paylaşım menüsü de seçilebilir)
const waViaWeb = () => shareDropsText() && !isTouch() && N.hasExtension() && state.settings.waTarget !== 'menu';
async function shareToWA(file, text, blob = file) {
  if (waViaWeb()) {
    if (!N.extAtLeast('1.1.0')) {
      toast("WhatsApp Web'e tek tıkla göndermek için eklentinin yeni sürümü gerekli.", { kind: 'err', timeout: 12000, action: { label: 'Nasıl güncellenir', fn: () => openSettings('reader') } });
      return false;
    }
    await copyText(text); // eklenti metni yerleştiremezse panoda dursun
    try {
      const r = await N.extWhatsApp({ blob, text, name: file.name });
      toast(r?.sekme === 'yeni'
        ? "WhatsApp Web açılıyor. Kanalı ya da sohbeti aç; görsel ve metin yerleşir, kontrol edip Gönder'e bas."
        : "WhatsApp Web'e geçildi. Görsel ve metin açık sohbete yerleşir; kontrol edip Gönder'e bas.", { timeout: 9000 });
      return true;
    } catch (e) {
      toast(`WhatsApp Web'e gönderilemedi: ${e.message}. Metin panoda; Görseli kopyala ile devam edebilirsin.`, { kind: 'err', timeout: 12000 });
      return false;
    }
  }
  const pc = shareDropsText();
  if (pc) {
    const copied = await copyText(text);
    if (copied) toast(`Metin panoda. WhatsApp'ta sohbeti seçince ${pasteHint()}.`, { timeout: 15000 });
  }
  const ok = await shareFiles({ files: [file], text });
  if (!ok) {
    downloadBlob(blob, file.name);
    if (!pc) await copyText(text);
    toast('Bu cihazda paylaşım menüsü yok: görsel indirildi, metin kopyalandı.');
  }
  return ok;
}
async function shareIG() {
  if (!hasContent()) { toast('Önce ürün bilgilerini gir.'); return; }
  const text = captionFor('ig');
  const blob = await exportBlob();
  const file = new File([blob], fileName(), { type: blob.type });
  await copyText(text);
  try {
    const ok = await shareFiles({ files: [file] });
    if (ok) toast('Instagram metni panoda: açıklamaya yapıştır.', { timeout: 7000 });
    else { downloadBlob(blob, file.name); toast('Görsel indirildi, Instagram metni kopyalandı.'); }
    saveHistory({ sharedAt: Date.now() }).catch(() => {});
  } catch (e) { if (e?.name !== 'AbortError') showError(e); }
}
async function saveHistory(extra = {}) {
  const p = state.post;
  if (!hasContent()) return;
  const image = await exportBlob();
  const thumb = await makeThumb(image, 240);
  const { bgPrev, ...rest } = p;
  await histPut({
    id: p.id, createdAt: p.createdAt, updatedAt: Date.now(), name: p.name || p.t1 || 'Adsız ürün', price: p.price, storeId: p.storeId,
    thumb, image, post: { ...rest, bgPrev: [] }, captionWA: captionFor('wa'), captionIG: captionFor('ig'), ...extra,
  });
  await histPrune(60);
}

async function onPrimary() {
  if (state.busy) return;
  const ps = primaryState();
  if (ps.act === 'share') return shareWA();
  if (ps.act === 'addbg') return $('#fileBg').click();
  if (ps.act === 'gemini') return sendToGemini();
  return prepareApi();
}
function onGenButton() {
  if (state.settings.engine === 'api') return generateImageApi();
  return sendToGemini();
}
function setEngine(v) {
  state.settings.engine = v;
  saveSettings();
  updateEngine();
  updateCTA();
}

// ---------- Yeni / geçmiş
function newPostFlow() {
  // Yarım kalan Gemini işi eski gönderiye aitti: yeni gönderiye karışmasın
  if (state.webJob) { const id = state.webJob.id; endWebJob(); N.extGeminiCancel(id); }
  state.webLate = null;
  const old = state.post;
  const had = hasContent(old);
  state.post = newPost();
  state.suggestions = [];
  syncForm();
  renderNow();
  saveDraft();
  showPane('edit');
  window.scrollTo({ top: 0 });
  if (had) toast('Yeni paylaşım başladı.', { action: { label: 'Geri al', fn: () => { state.post = old; syncForm(); renderNow(); saveDraft(); } } });
}
async function openHistory() {
  const dlg = $('#dlgHistory');
  let items = [];
  try { items = await histAll(); } catch (e) { showError(e); }
  const render = (q = '') => {
    revokeUrls('hist');
    const ql = trLower(q.trim());
    const list = items.filter((it) => !ql || trLower(it.name || '').includes(ql));
    $('#histEmpty').hidden = list.length > 0;
    if (!items.length) $('#histEmpty').textContent = 'Hazırladığın paylaşımlar burada birikir. Görsel hazır olduğunda ya da paylaştığında otomatik kaydedilir.';
    else if (!list.length) $('#histEmpty').textContent = 'Bu aramayla eşleşen paylaşım yok.';
    $('#histList').replaceChildren(...list.map((it) => {
      const st = it.storeId ? state.settings.stores[it.storeId] : null;
      return el('li', {}, [
        el('img', { src: objUrl('hist', it.thumb || it.image), alt: '' }),
        el('div', { class: 'meta' }, [
          el('p', { class: 't', text: it.name }),
          el('p', { class: 's', text: [st?.name, it.price ? `${fmtPrice(it.price)} TL` : '', fmtDate(it.updatedAt)].filter(Boolean).join(', ') }),
          el('div', { class: 'btn-row' }, [
            el('button', { type: 'button', class: 'btn small', 'data-h': 'open', 'data-id': it.id }, 'Aç'),
            el('button', { type: 'button', class: 'btn small', 'data-h': 'share', 'data-id': it.id }, 'Paylaş'),
            el('button', { type: 'button', class: 'btn small', 'data-h': 'del', 'data-id': it.id }, 'Sil'),
          ]),
        ]),
      ]);
    }));
  };
  render();
  $('#histSearch').value = '';
  $('#histSearch').oninput = (e) => render(e.target.value);
  $('#histList').onclick = async (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    const it = items.find((x) => x.id === b.dataset.id);
    if (!it) return;
    if (b.dataset.h === 'open') {
      state.post = normalizePost(structuredClone(it.post));
      state.suggestions = [];
      syncForm();
      await renderNow();
      saveDraft();
      dlg.close();
      showPane('preview');
    } else if (b.dataset.h === 'share') {
      try {
        const f = new File([it.image], `${slugify(state.settings.channel, 16)}-${slugify(it.name, 36)}.${(it.image.type || '').includes('png') ? 'png' : 'jpg'}`, { type: it.image.type || 'image/jpeg' });
        await shareToWA(f, it.captionWA, it.image);
      } catch (err) { if (err?.name !== 'AbortError') showError(err); }
    } else if (b.dataset.h === 'del') {
      await histDel(it.id);
      items = items.filter((x) => x.id !== it.id);
      render($('#histSearch').value);
    }
  };
  dlg.showModal();
}

// ---------- Ayarlar
function modelLabel(m, rec) { return `${m.name || m.id}${rec ? ' (önerilen)' : ''}`; }
function fillModelSelects() {
  const s = state.settings;
  const img = s.models.image.length ? s.models.image : G.IMAGE_FALLBACKS.map((id) => ({ id, name: id }));
  const txt = s.models.text.length ? s.models.text : G.TEXT_FALLBACKS.map((id) => ({ id, name: id }));
  fillSelect($('#sImgModel'), img.map((m, i) => [m.id, modelLabel(m, i === 0 && s.models.image.length)]), s.imageModel || img[0].id);
  fillSelect($('#sTxtModel'), txt.map((m, i) => [m.id, modelLabel(m, i === 0 && s.models.text.length)]), s.textModel || txt[0].id);
}
function setConn(text, kind = '') {
  const n = $('#connStatus');
  n.textContent = text;
  n.style.color = kind === 'ok' ? 'var(--ok)' : kind === 'err' ? 'var(--alarm)' : '';
}
async function connect() {
  const s = state.settings;
  const key = $('#sKey').value.trim();
  if (!key) { setConn('Önce anahtarı yapıştır.', 'err'); return; }
  s.apiKey = key;
  saveSettings();
  setConn('Bağlanıyor…');
  const btn = $('#btnConnect');
  btn.setAttribute('aria-busy', 'true');
  try {
    const { image, text } = G.classifyModels(await G.listModels(key));
    s.models = { image, text };
    s.modelsAt = Date.now();
    if (!image.some((m) => m.id === s.imageModel)) s.imageModel = image[0]?.id || '';
    if (!text.some((m) => m.id === s.textModel)) s.textModel = text[0]?.id || '';
    saveSettings();
    fillModelSelects();
    setConn(`Bağlandı: ${text.length} metin, ${image.length} görsel modeli bulundu.`, 'ok');
    updateEngine();
    updateBgTools();
    updateSetupCard();
  } catch (e) {
    setConn(e.message, 'err');
  } finally { btn.setAttribute('aria-busy', 'false'); }
}
async function refreshModelsIfStale() {
  const s = state.settings;
  if (!s.apiKey || Date.now() - (s.modelsAt || 0) < 3 * 86400e3 || !navigator.onLine) return;
  try {
    const { image, text } = G.classifyModels(await G.listModels(s.apiKey));
    if (!image.length && !text.length) return;
    s.models = { image, text };
    s.modelsAt = Date.now();
    if (!image.some((m) => m.id === s.imageModel)) s.imageModel = image[0]?.id || s.imageModel;
    if (!text.some((m) => m.id === s.textModel)) s.textModel = text[0]?.id || s.textModel;
    saveSettings();
  } catch { /* sessiz */ }
}
function thumbsInto(wrap, blobs, group, { onRemove, onAdd, max, cover = true }) {
  revokeUrls(group);
  const kids = blobs.map((b, i) => el('div', { class: `thumb${cover ? ' cover' : ''}` }, [
    el('img', { src: objUrl(group, b), alt: '' }),
    el('button', { type: 'button', class: 'x', 'aria-label': 'Kaldır', onclick: () => onRemove(i) }, icon('i-x')),
  ]));
  if (blobs.length < max) kids.push(el('button', { type: 'button', class: 'thumb-add', 'aria-label': 'Ekle', onclick: onAdd }, icon('i-plus')));
  wrap.replaceChildren(...kids);
}
function renderPersonThumbs() {
  const s = state.settings;
  thumbsInto($('#personThumbs'), s.person, 'person', {
    max: 4,
    onRemove: (i) => { s.person.splice(i, 1); saveSettings(); renderPersonThumbs(); renderStyle(); updateSetupCard(); },
    onAdd: () => $('#filePerson').click(),
  });
  thumbsInto($('#styleThumbs'), s.style ? [s.style] : [], 'style', {
    max: 1,
    onRemove: () => { s.style = null; saveSettings(); renderPersonThumbs(); },
    onAdd: () => $('#fileStyle').click(),
  });
}
function storeField(id, key, label, value, { hint = '', type = 'text', placeholder = '' } = {}) {
  const fid = `ss-${id}-${key}`;
  const input = el('input', { id: fid, type, 'data-store': id, 'data-sf': key, value: value ?? '', placeholder, spellcheck: 'false', autocomplete: 'off' });
  return el('div', { class: 'field' }, [el('label', { for: fid }, label), input, hint ? el('p', { class: 'hint' }, hint) : null]);
}
function renderStoreSettings() {
  const s = state.settings;
  const wrap = $('#storeSettings');
  revokeUrls('logos');
  wrap.replaceChildren(...STORE_ORDER.map((id) => {
    const st = s.stores[id];
    const logo = (key, label) => el('div', { class: 'logo-row' }, [
      st[key] ? el('div', { class: 'thumb' }, [el('img', { src: objUrl('logos', st[key]), alt: '' })]) : null,
      el('div', {}, [
        el('p', { class: 'label', text: label }),
        el('div', { class: 'btn-row' }, [
          el('button', { type: 'button', class: 'btn small', 'data-logo': key, 'data-store': id }, st[key] ? 'Değiştir' : 'Logo ekle'),
          st[key] ? el('button', { type: 'button', class: 'btn small', 'data-logo-del': key, 'data-store': id }, 'Kaldır') : null,
        ]),
      ]),
    ]);
    const inkSel = el('select', { id: `ss-${id}-ink`, 'data-store': id, 'data-sf': 'ink' }, [new Option('Beyaz', '#FFFFFF'), new Option('Koyu', '#111111')]);
    inkSel.value = (st.ink || '#FFFFFF').toUpperCase() === '#111111' ? '#111111' : '#FFFFFF';
    const mob = el('label', { class: 'switch' }, [el('input', { type: 'checkbox', 'data-store': id, 'data-sf': 'mobileOnly', ...(st.mobileOnly ? { checked: true } : {}) }), el('span', { text: 'Varsayılan: mobil uygulamaya özel' })]);
    const body = el('div', { class: 'store-body' }, [
      el('div', { class: 'grid-2' }, [storeField(id, 'name', 'Mağaza adı', st.name), storeField(id, 'domain', 'Görselde yazan alan adı', st.domain)]),
      el('div', { class: 'grid-2' }, [
        el('div', { class: 'field' }, [el('label', { for: `ss-${id}-color` }, 'Rozet rengi'), el('input', { id: `ss-${id}-color`, type: 'color', 'data-store': id, 'data-sf': 'color', value: st.color })]),
        el('div', { class: 'field' }, [el('label', { for: `ss-${id}-ink` }, 'Rozet yazı rengi'), inkSel]),
      ]),
      logo('logoSquare', 'Kare logo (sol üst rozet)'),
      logo('logoWide', 'Yatay logo (sağ üst)'),
      storeField(id, 'support', 'Destek satırı', st.support),
      storeField(id, 'supportMobile', 'Mobil destek satırı', st.supportMobile, { hint: '{mağaza} yerine mağaza adı yazılır.' }),
      id === 'amazon' ? storeField(id, 'amazonTag', 'Amazon ortaklık etiketi (tag)', s.amazonTag, { placeholder: 'teknoyasam-21', hint: 'Tam Amazon linki yapıştırınca bu etiket otomatik eklenir.' }) : null,
      storeField(id, 'affHosts', 'Destekli link alan adları', (st.affHosts || []).join(', '), { hint: 'Bu alan adındaki linkler destekli sayılır (ör. app.hb.biz).' }),
      storeField(id, 'affMarks', 'Destekli link işareti', (st.affMarks || []).join(', '), { hint: 'Linkte bu ifade geçerse destekli sayılır (ör. tag=, ref=, aff=).' }),
      storeField(id, 'convert', 'Link dönüştürme şablonu', st.convert, { placeholder: '{url}?ref=KODUN', hint: 'Normal linki destekli linke çevirir. {url}: ürün linki, {url_kodlu}: kodlanmış link.' }),
      storeField(id, 'panel', 'Ortaklık paneli adresi', st.panel, { type: 'url', placeholder: 'https://…', hint: 'Destekli link ürettiğin sayfa; "Ortaklık panelini aç" düğmesi buraya gider.' }),
      storeField(id, 'hosts', 'Mağazanın alan adları', (st.hosts || []).join(', '), { hint: 'Yapıştırılan linkten mağazayı tanımak için.' }),
      mob,
    ]);
    const hasRules = (st.affHosts || []).length || (st.affMarks || []).length || (id === 'amazon' && s.amazonTag);
    return el('details', { class: 'store-set', 'data-id': id }, [
      el('summary', {}, [el('span', { class: 'dot', style: `--c:${st.color}` }), el('span', { text: st.name }), el('span', { class: 'aff-mini', text: hasRules ? 'link kontrolü açık' : 'link kontrolü yok' })]),
      body,
    ]);
  }));
}
// Bilgisayar: yan yana pencereler. Oklar bir pencere kaydırır; kenarda daha pencere varsa ok ve solma görünür.
function setupWindowStrip() {
  const strip = $('#editor'), wrap = $('#editorWrap'), prev = $('#winPrev'), next = $('#winNext');
  const desk = matchMedia('(min-width: 980px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wins = () => [...strip.children].filter((el) => el.offsetParent !== null);
  function edges() {
    const max = strip.scrollWidth - strip.clientWidth;
    const on = desk.matches && max > 4;
    const l = on && strip.scrollLeft > 4, r = on && strip.scrollLeft < max - 4;
    wrap.toggleAttribute('data-l', l); wrap.toggleAttribute('data-r', r);
    prev.hidden = !l; next.hidden = !r;
  }
  function step(dir) {
    const x = strip.scrollLeft, list = wins();
    const hedef = dir > 0 ? list.find((w) => w.offsetLeft > x + 8) : [...list].reverse().find((w) => w.offsetLeft < x - 8);
    strip.scrollTo({ left: hedef ? hedef.offsetLeft : (dir > 0 ? strip.scrollWidth : 0), behavior: reduce.matches ? 'auto' : 'smooth' });
  }
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  const pencereOf = (t) => (desk.matches && t?.closest ? t.closest('#editor > *') : null);
  function goster(win) {
    const x = strip.scrollLeft, sol = win.offsetLeft, sag = sol + win.offsetWidth;
    if (sol >= x - 1 && sag <= x + strip.clientWidth + 1) return;
    strip.scrollTo({ left: sol, behavior: reduce.matches ? 'auto' : 'smooth' });
  }
  const azGorunur = (win) => {
    const x = strip.scrollLeft;
    return Math.min(win.offsetLeft + win.offsetWidth, x + strip.clientWidth) - Math.max(win.offsetLeft, x) < win.offsetWidth / 2;
  };
  // Kenarda azıcık görünen pencereye tıklamak onu içeri kaydırır; içindeki bir düğmeye yanlışlıkla basılmaz
  strip.addEventListener('mousedown', (e) => { const w = pencereOf(e.target); if (w && azGorunur(w)) e.preventDefault(); }, true);
  strip.addEventListener('click', (e) => {
    const w = pencereOf(e.target);
    if (!w || !azGorunur(w)) return;
    e.preventDefault(); e.stopPropagation();
    goster(w);
  }, true);
  // Tab ile ya da kodla yarım görünen penceredeki bir alana gelinince o pencere tam görünür olur
  strip.addEventListener('focusin', (e) => { const w = pencereOf(e.target); if (w) requestAnimationFrame(() => goster(w)); });
  strip.addEventListener('scroll', edges, { passive: true });
  new ResizeObserver(edges).observe(strip);
  desk.addEventListener('change', edges);
  edges();
}
function openSettings(section) {
  const s = state.settings;
  $('#sKey').value = s.apiKey;
  fillModelSelects();
  $('#sSize').value = s.imageSize;
  setSeg('#sEngineSeg', s.engine);
  $('#sPersonGender').value = s.personGender;
  renderPersonThumbs();
  $('#sHeadlines').value = s.headlines.join('\n');
  $('#sIgLink').value = s.igLinkLine;
  $('#sIgKeepLink').checked = s.igKeepLink;
  $('#sIgBold').checked = s.igBold;
  $('#sTags').value = s.igHashtags;
  $('#sBanner').value = s.bannerColor;
  $('#sExport').value = s.exportType;
  $('#sRotateTheme').checked = s.rotateTheme;
  $('#sBackupKey').checked = s.backupKey;
  $('#sResolver').value = s.resolverUrl;
  $('#sHandoff').value = s.handoffChoice || '';
  const android = /Android/i.test(navigator.userAgent);
  $('#sWaTarget').value = s.waTarget || '';
  $('#readerStatus').textContent = N.hasExtension()
    ? (N.extAtLeast(N.EXT_LATEST)
      ? `Bu tarayıcıda eklenti kurulu (sürüm ${N.extVersion()}). Link yapıştırınca ürün kendiliğinden okunur; WhatsApp'ta paylaş, WhatsApp Web'e yerleştirir.`
      : `Eklentinin yeni sürümü var (${N.EXT_LATEST}, sende ${N.extVersion()}): zip'i indir, eski klasörün üstüne çıkar, chrome://extensions'ta eklentinin yenile (↻) düğmesine bas.`)
    : android ? 'Telefonda: Fırsat Okuyucu uygulamasını kur, mağaza uygulamasında Paylaş → Fırsat Okuyucu de.' : 'Bu tarayıcıda okuyucu eklentisi yok.';
  $('#readerStatus').dataset.k = N.hasExtension() ? (N.extAtLeast(N.EXT_LATEST) ? 'ok' : 'warn') : '';
  renderGeminiChat();
  renderChannelLogo();
  if (!$('#sResolverTry').value && state.post.link) $('#sResolverTry').value = state.post.link;
  if (!$('#resolverStatus').textContent) setResolverStatus(s.resolverUrl ? 'Kayıtlı. Çalıştığını görmek için Dene\'ye bas.' : '');
  renderStoreSettings();
  setConn(s.apiKey ? (s.modelsAt ? `Bağlı. Modeller ${fmtDate(s.modelsAt)} tarihinde güncellendi.` : 'Anahtar kayıtlı. Modelleri getirmek için Bağlan\'a bas.') : '');
  $('#appInfo').textContent = `Sürüm ${APP_VERSION}. ${isStandalone() ? 'Yüklü uygulama olarak çalışıyor.' : 'Tarayıcıda çalışıyor; üstteki "Uygulamayı yükle" ile kurabilirsin.'}`;
  $('#waTargetField').hidden = isTouch();
  const dlg = $('#dlgSettings');
  if (!dlg.open) dlg.showModal();
  // İstenen bölüm hangi sekmedeyse onu aç; "Gelişmiş" gibi kapalı bir bölmedeyse bölmeyi de aç
  const target = section ? $(`#set-${section}`) : null;
  const tab = (target && state.setTabs.paneOf(target)) || state.settingsTab || 'gorsel';
  requestAnimationFrame(() => {
    state.setTabs.go(tab, { smooth: false });
    if (!target) return;
    for (let d = target.parentElement?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
    requestAnimationFrame(() => target.scrollIntoView({ block: 'start', inline: 'nearest' }));
  });
}
function setResolverStatus(text, kind = '') {
  const n = $('#resolverStatus');
  n.textContent = text;
  n.dataset.k = kind;
}
async function setResolver(raw) {
  const s = state.settings;
  const v = String(raw || '').trim();
  if (!v) { s.resolverUrl = ''; saveSettings(); setResolverStatus('Link çözücü kapalı.'); return; }
  if (!R.isResolverUrl(v)) { setResolverStatus('Bu bir Apps Script web uygulaması adresi değil. "…/exec" ile biten adresi yapıştır.', 'err'); return; }
  const url = R.withKey(v, s.resolverDraftKey);
  $('#sResolver').value = url;
  setResolverStatus('Deneniyor…', 'busy');
  const t0 = Date.now();
  try {
    const j = await R.pingResolver(url);
    s.resolverUrl = url; saveSettings(); state.resolverWarned = false;
    const old = (j.surum || 1) < R.SCRIPT_VERSION;
    setResolverStatus(old
      ? `Çalışıyor ama kod eski (sürüm ${j.surum || 1}). Kurulum → Kodu kopyala (artık tek satır), Apps Script'te her şeyi silip yapıştır, kaydet; Dağıt → Dağıtımları yönet → kalem → Sürüm: Yeni sürüm → Dağıt. Adres değişmez; bundan sonraki güncellemeler kendiliğinden gelir.`
      : `Çalışıyor (${((Date.now() - t0) / 1000).toFixed(1)} sn).`, old ? 'err' : 'ok');
    const test = $('#sResolverTry').value.trim();
    if (!old && /^https?:\/\//i.test(test)) await traceReader(test, url);
  } catch (e) {
    s.resolverUrl = url; saveSettings();
    setResolverStatus(e.message, 'err');
  }
}
// Ayarlar'da bir linkin nasıl açıldığını adım adım göster (sorun ararken ekran görüntüsü alınabilsin)
async function traceReader(link, base = '') {
  const box = $('#resolverTrace');
  box.hidden = false;
  box.textContent = 'Link deneniyor…';
  const t0 = Date.now();
  const useExt = !base && N.hasExtension();
  if (!useExt && !base) base = state.settings.resolverUrl;
  if (!useExt && !base) { box.textContent = 'Bu cihazda okuyucu yok: PC\'de eklentiyi kur, Android\'de Fırsat Okuyucu uygulamasıyla paylaş ya da bulut çözücüyü ekle.'; return; }
  try {
    const r = useExt ? await N.extRead(link) : await R.resolveLink(base, link, { timeout: 25000 });
    const host = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.slice(0, 38) + (x.pathname.length > 38 ? '…' : '') : ''); } catch { return String(u).slice(0, 50); } };
    const lines = [`${((Date.now() - t0) / 1000).toFixed(1)} sn · ${useExt ? `eklenti ${N.extVersion()}` : `çözücü sürüm ${r.surum || 1}`}`];
    for (const d of r.denemeler || []) lines.push(`${d.ua}: ${(d.iz || []).map((x) => `${x.s || '×'}${x.sv ? ` [${x.sv}${x.t ? `: ${x.t}` : ''}]` : x.t ? ` [${x.t}]` : ''}${x.hata ? ` ${x.hata}` : ''}`).join(' → ')} · ${host(d.url)}${d.ad ? ' · ad ✓' : ''}${d.fiyat ? ' · fiyat ✓' : ''}`);
    if (!r.denemeler) lines.push(`son adres: ${host(r.url)} (${r.status || '?'})`);
    const name = (r.urun || isProductUrl(r.url)) && !r.blocked ? cleanPageTitle(r.title) : '';
    lines.push(`Ad: ${name || (isProductUrl(r.url) ? `${nameFromUrl(r.url) || '-'} (linkten)` : '-')}`);
    lines.push(`Fiyat: ${parsePrice(r.price) ? `${fmtPrice(parsePrice(r.price))} TL` : '-'} · Fotoğraf: ${r.image ? 'var' : 'yok'}${r.blocked ? ' · mağaza engelledi' : ''}`);
    if (state.post.sharedText) lines.push(`Son paylaşım metni: ${state.post.sharedText}`);
    box.textContent = lines.join('\n');
  } catch (e) {
    box.textContent = `Hata: ${e.message}`;
  }
}
function applyHashConfig() {
  const payload = N.readPayload(location.hash);
  if (payload) {
    history.replaceState(null, '', location.pathname + location.search);
    applyReaderPayload(payload).catch((e) => { console.warn(e); toast(`Okuyucu bilgisi alınamadı: ${e.message}`, { kind: 'err' }); });
    return;
  }
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const v = h.get('cozucu');
  if (!v) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (!R.isResolverUrl(v)) { toast('Kurulum linki geçersiz.', { kind: 'err' }); return; }
  state.settings.resolverUrl = v.trim();
  saveSettings.flush();
  toast('Link çözücü eklendi. Kısa linkler artık açılacak.', { timeout: 6000 });
}
// Android "Fırsat Okuyucu" uygulamasından gelen ürün (link telefonda, gerçek tarayıcı motoruyla okundu)
async function applyReaderPayload(d) {
  const url = extractUrl(String(d.link || '')) || extractUrl(String(d.paylasim || ''));
  if (!url) { toast('Okuyucudan link gelmedi.', { kind: 'err' }); return; }
  $('#dlgSettings').open && $('#dlgSettings').close();
  if (hasContent()) state.post = newPost();
  state.suggestions = [];
  const p = state.post;
  p.sharedText = String(d.paylasim || '').replace(/\s+/g, ' ').slice(0, 200);
  p.resolvedLink = url; // okuma telefonda yapıldı, bulut çözücüye gerek yok
  p.resolveInfo = { url: d.son || url, status: d.durum || (d.ad ? 200 : 0), urun: !!d.ad };
  if (isProductUrl(d.son || '')) p.finalUrl = d.son;
  syncForm();
  setLink(url, { silent: true, auto: false });
  const got = applyResolved({ url: d.son || url, title: d.ad || '', price: d.fiyat || '', old: d.eski || '', currency: d.para || '', urun: !!d.ad, blocked: !!d.engel, status: p.resolveInfo.status });
  if (!p.name) {
    const hint = cleanShareText(String(d.paylasim || ''), url);
    if (hint) { p.name = hint; p.nameSrc = 'share'; applyAutoTitles(true); }
  }
  if (typeof d.gorsel === 'string' && d.gorsel.startsWith('data:image/') && !LOGO_RE.test(String(d.gorselAdres || ''))) {
    try { await addProductImages([dataURLToBlob(d.gorsel)], { silent: true }); got.push('fotoğraf'); } catch (e) { console.warn(e); }
  }
  syncForm();
  maybeAdaptRecipe();
  changed();
  saveDraft();
  showPane('edit');
  const secs = d.sure ? ` (${Math.max(1, Math.round(d.sure / 1000))} sn)` : '';
  showFillNote(got.length ? [`${got.join(', ')} telefonda okundu${secs}. Fiyatı kontrol et.`, ...(got.notes || [])].join(' ') : `Okuyucu bu sayfayı okuyamadı${d.hata ? ` (${d.hata})` : ''}. ${SHOT_HINT()}`, got.length ? 'ok' : '');
  if (state.settings.apiKey && p.name) autoFill();
}
async function speedTest() {
  const s = state.settings;
  if (!s.apiKey) { toast('Önce API anahtarını ekle.'); return; }
  const btn = $('#btnSpeed'), box = $('#speedOut');
  const list = (s.models?.text || []).map((m) => m.id);
  const models = [...new Set([s.textModel || list[0], ...fastModels(), list.find((m) => /^gemini-\d[\d.]*-flash$/.test(m)), 'gemini-2.5-flash'].filter(Boolean))].slice(0, 5);
  btn.setAttribute('aria-busy', 'true');
  box.hidden = false;
  box.textContent = `Deneniyor: ${models.join(', ')}…`;
  try {
    // Her model bitince satırı hemen göster
    const line = (r) => `${r.ok ? '✓' : '×'} ${r.model}: ${(r.ms / 1000).toFixed(1)} sn${r.ok ? '' : ` · ${r.code === 'timeout' ? 'zaman aşımı' : r.msg}`}`;
    const rows = models.map((m) => `… ${m}`);
    const res = await Promise.all(models.map((m, i) => G.speedTest({ key: s.apiKey, models: [m], timeout: 20000 }).then(([r]) => {
      rows[i] = line(r);
      box.textContent = rows.join('\n');
      return r;
    })));
    const lines = res.map(line);
    const best = res.filter((r) => r.ok).sort((a, b) => a.ms - b.ms)[0];
    const cur = res.find((r) => r.model === s.textModel);
    if (best && (!cur || !cur.ok || cur.ms > best.ms * 2 + 1500)) {
      if (!(s.models?.text || []).some((m) => m.id === best.model)) s.models = { ...s.models, text: [{ id: best.model, name: best.model }, ...(s.models?.text || [])] };
      s.textModel = best.model;
      saveSettings();
      fillModelSelects();
      lines.push(`Metin modeli en hızlısı olan ${best.model} yapıldı.`);
    } else if (!best) {
      lines.push('Hiçbir model yanıt vermedi: internet bağlantısını ve API anahtarını kontrol et.');
    }
    box.textContent = lines.join('\n');
  } finally {
    btn.setAttribute('aria-busy', 'false');
  }
}
function onSettingsClosed() {
  buildSelectsAfterSettings();
  syncForm();
  renderNow();
  updateSetupCard();
}
function buildSelectsAfterSettings() { renderHeadlines(); }

async function exportBackup() {
  const s = state.settings;
  const enc = async (b) => (b ? blobToDataURL(b) : null);
  const stores = {};
  for (const id of STORE_ORDER) {
    const st = s.stores[id];
    stores[id] = { ...st, logoSquare: await enc(st.logoSquare), logoWide: await enc(st.logoWide) };
  }
  const out = {
    app: 'firsat-studyo', v: 1, at: new Date().toISOString(),
    settings: { ...s, apiKey: s.backupKey ? s.apiKey : '', stores, person: await Promise.all(s.person.map(enc)), style: await enc(s.style), channelLogo: await enc(s.channelLogo) },
  };
  downloadBlob(new Blob([JSON.stringify(out)], { type: 'application/json' }), `${slugify(s.channel || 'firsat', 16)}-studyo-yedek-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Yedek dosyası indirildi.');
}
// Kanal logosu (Tekno Yaşam): uygulamayla gelir, bir kez konur; kullanıcı kaldırır ya da değiştirirse ona dokunulmaz
async function applyChannelLogo() {
  const s = state.settings;
  if (s.channelLogo || s.channelLogoSet) return;
  try {
    const r = await fetch('./logolar/tekno-yasam.webp');
    if (!r.ok) return;
    s.channelLogo = await r.blob();
  } catch { return; } // çevrimdışı: sonra yeniden denenir
  s.channelLogoSet = true;
  saveSettings.flush();
}
function renderChannelLogo() {
  const s = state.settings;
  const box = $('#channelLogoThumb');
  box.replaceChildren();
  if (s.channelLogo) {
    const im = el('img', { alt: 'Kanal logosu' });
    im.src = URL.createObjectURL(s.channelLogo);
    im.onload = () => URL.revokeObjectURL(im.src);
    box.append(im);
  }
  $('#channelLogoInfo').textContent = s.channelLogo
    ? 'Her paylaşım görselinde fiyat satırının sağında durur. Bir gönderide istemezsen Görsel → Görsel üstü etiketler\'den kapat.'
    : 'Kanal logosu yok; görsellere logo eklenmiyor.';
  $('#btnChannelLogoDel').hidden = !s.channelLogo;
  $('#btnChannelLogo').textContent = s.channelLogo ? 'Logoyu değiştir' : 'Logo yükle';
}
// Uygulamayla gelen mağaza logoları: boş yerlere bir kez konur; kullanıcı silerse geri gelmez
const LOGO_PACK = 1;
const BUNDLED_LOGOS = {
  amazon: ['kare', 'yatay'], hepsiburada: ['kare', 'yatay'], n11: ['kare', 'yatay'],
  incehesap: ['kare'], gaminggen: ['kare'], pckolik: ['kare', 'yatay'],
};
async function applyBundledLogos({ force = false } = {}) {
  const s = state.settings;
  if (!force && s.logoPack >= LOGO_PACK) return 0;
  let n = 0;
  await Promise.all(Object.entries(BUNDLED_LOGOS).flatMap(([id, kinds]) => kinds.map(async (k) => {
    const st = s.stores[id];
    const key = k === 'kare' ? 'logoSquare' : 'logoWide';
    if (!st || st[key]) return;
    try {
      const r = await fetch(`./logolar/${id}-${k}.png`);
      if (r.ok) { st[key] = await r.blob(); n++; }
    } catch { /* çevrimdışı: sonra yeniden denenir */ }
  })));
  s.logoPack = LOGO_PACK;
  saveSettings.flush();
  return n;
}
async function importBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    // Logo paketi: yalnızca mağaza logolarını ekler, diğer ayarlara dokunmaz
    if (j?.app === 'firsat-studyo' && j.tur === 'logolar' && j.logolar) {
      let n = 0;
      for (const [id, l] of Object.entries(j.logolar)) {
        const st = state.settings.stores[id];
        if (!st || !l) continue;
        const kare = dataURLToBlob(l.kare), yatay = dataURLToBlob(l.yatay);
        if (kare) { st.logoSquare = kare; n++; }
        if (yatay) { st.logoWide = yatay; n++; }
      }
      saveSettings.flush();
      await renderNow();
      if ($('#dlgSettings').open) openSettings('stores');
      toast(n ? `${n} mağaza logosu eklendi. Bundan sonra görsellerde kendiliğinden kullanılır.` : 'Pakette logo yok.', { timeout: 7000 });
      return;
    }
    if (j?.app !== 'firsat-studyo' || !j.settings) throw new Error('Bu dosya bir Fırsat Stüdyosu yedeği değil.');
    const s = j.settings;
    for (const id of Object.keys(s.stores || {})) {
      s.stores[id].logoSquare = dataURLToBlob(s.stores[id].logoSquare);
      s.stores[id].logoWide = dataURLToBlob(s.stores[id].logoWide);
    }
    s.person = (s.person || []).map(dataURLToBlob).filter(Boolean);
    s.style = dataURLToBlob(s.style);
    s.channelLogo = dataURLToBlob(s.channelLogo);
    if (!s.apiKey) s.apiKey = state.settings.apiKey;
    state.settings = mergeSettings(s);
    saveSettings.flush();
    openSettings();
    toast('Yedek içe aktarıldı.');
  } catch (e) { toast(`İçe aktarılamadı: ${e.message}`, { kind: 'err', timeout: 8000 }); }
}

// ---------- Uygulama kurulumu ve güncelleme
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  // Yeni sürüm hazır olunca: kimse dokunmadan açıldıysa hemen, kullanılıyorsa uygulama arka plana
  // geçince geç. Bu arada üst çubukta Güncelle düğmesi durur; bildirim kaçırılsa da güncelleme kaybolmaz.
  let touched = false;
  for (const t of ['pointerdown', 'keydown']) window.addEventListener(t, () => { touched = true; }, { once: true, capture: true });
  let waiting = null, applying = false, lastCheck = Date.now();
  const apply = () => {
    if (!waiting || applying) return;
    applying = true;
    saveDraft.flush();
    saveSettings.flush();
    waiting.postMessage('SKIP_WAITING');
  };
  state.applyUpdate = apply;
  const onWaiting = (w) => {
    waiting = w;
    if (!touched || document.hidden || state.updateRequested) { apply(); return; }
    $('#btnApplyUpdate').hidden = false;
  };
  $('#btnApplyUpdate').addEventListener('click', apply);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { apply(); return; }
    // Uzun süre açık kalan uygulama da yeni sürümü fark etsin
    if (Date.now() - lastCheck > 30 * 60 * 1000) { lastCheck = Date.now(); state.swReg?.update().catch(() => {}); }
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    state.swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) onWaiting(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) onWaiting(nw); });
    });
  }).catch((e) => console.warn('SW', e));
  // Yalnızca güncellemede yenile; ilk kurulumda sayfayı yenilemek yazılanları ve bildirimleri kaybettirir
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloading) return; reloading = true; location.reload(); });
}
function setupInstall() {
  const btn = $('#btnInstall');
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.installPrompt = e; if (!isStandalone()) btn.hidden = false; });
  btn.addEventListener('click', async () => {
    const e = state.installPrompt;
    if (!e) { toast('Tarayıcı menüsünden "Uygulamayı yükle" ya da "Ana ekrana ekle"yi seç.'); return; }
    e.prompt();
    const { outcome } = await e.userChoice.catch(() => ({ outcome: 'dismissed' }));
    state.installPrompt = null;
    btn.hidden = true;
    if (outcome === 'accepted') toast('Fırsat Stüdyosu yükleniyor…');
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; toast('Yüklendi. Artık ana ekrandan ve paylaşım menüsünden açabilirsin.'); });
}

// ---------- Paylaşım hedefi (Android'de "Paylaş → Fırsat Stüdyosu")
async function applyShared(sh) {
  const files = (sh.files || []).map((f) => (f?.blob instanceof Blob ? f.blob : f)).filter((b) => b instanceof Blob && b.size > 0 && (!b.type || b.type.startsWith('image/')));
  const rawUrl = extractUrl(sh.url) || extractUrl(sh.text) || extractUrl(sh.title);
  const url = rawUrl && !isGoogleUrl(rawUrl) ? rawUrl : '';
  if (url) {
    if (hasContent()) state.post = newPost();
    state.suggestions = [];
    const hint = cleanShareText([sh.title, sh.text].filter(Boolean).join(' '), rawUrl);
    state.post.sharedText = [sh.title, sh.text].filter(Boolean).join(' | ').replace(/\s+/g, ' ').slice(0, 200);
    syncForm();
    setLink(url, { silent: true });
    if (hint) { state.post.name = hint; state.post.nameSrc = 'share'; applyAutoTitles(true); }
    if (files.length) await addProductImages(files, { silent: true });
    syncForm();
    maybeAdaptRecipe();
    await renderNow();
    saveDraft();
    showPane('edit');
    const st = curStore();
    const aff = st ? affiliateStatus(state.post.link, state.post.storeId, st, state.settings).state : 'none';
    toast(aff === 'plain' ? 'Ürün alındı. Dikkat: link destekli görünmüyor.' : aff === 'aff' ? 'Ürün alındı, destekli link tamam. Fiyatı gir.' : 'Ürün alındı. Fiyatı gir ve devam et.', { timeout: 6000 });
    return;
  }
  if (files.length) {
    const p = state.post;
    if (p.awaiting && Date.now() - p.awaiting < AWAIT_MS) {
      await setBg(files[0], 'gemini');
      toast('Gemini görseli eklendi; yazılar ve fiyat basıldı.');
    } else if (p.link && needsName(p) && state.settings.apiKey) {
      // Link okunamamıştı: bu, ürün sayfasının ekran görüntüsü; ad ve fiyatı ondan oku
      showPane('edit');
      await fillFromShot(files[0]);
    } else chooseImageUse(files[0]);
    return;
  }
  const text = cleanShareText([sh.title, sh.text].filter(Boolean).join(' '));
  if (text && !state.post.name) { state.post.name = text; applyAutoTitles(); syncForm(); renderNow(); saveDraft(); }
}
async function handleLaunch() {
  applyHashConfig();
  window.addEventListener('hashchange', applyHashConfig);
  // Uygulama zaten açıkken Android okuyucusu yeni bir ürünle açarsa
  window.launchQueue?.setConsumer?.((lp) => {
    try {
      const u = new URL(lp.targetURL);
      if (u.hash && u.hash !== location.hash) { history.replaceState(null, '', u.pathname + u.search + u.hash); applyHashConfig(); }
    } catch { /* yok say */ }
  });
  const q = new URLSearchParams(location.search);
  if (q.has('share')) { try { const sh = await sharedTake(); if (sh) await applyShared(sh); } catch (e) { console.warn(e); } }
  if (q.has('new')) newPostFlow();
  if (q.get('view') === 'history') openHistory();
  if ([...q.keys()].length) history.replaceState(null, '', location.pathname);
}

// ---------- Emoji seçici
function openEmoji(btn) {
  state.emojiFor = { list: btn.dataset.list, i: +btn.dataset.i };
  const pop = $('#emojiPop');
  const r = btn.getBoundingClientRect();
  const w = Math.min(292, window.innerWidth * 0.92);
  pop.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left))}px`;
  const below = r.bottom + 6;
  pop.style.top = below + 230 > window.innerHeight ? `${Math.max(8, r.top - 236)}px` : `${below}px`;
  try { pop.showPopover(); } catch { /* yok */ }
}

// ---------- Olaylar
function bindEvents() {
  // Üst çubuk
  $('#btnNew').addEventListener('click', newPostFlow);
  $('#btnHistory').addEventListener('click', openHistory);
  setupWindowStrip();
  setupPriceFit();
  state.setTabs = setupSlideTabs({ tablist: $('#setTabs'), track: $('#setTrack'), onChange: (t) => { state.settingsTab = t; } });
  $('#btnSettings').addEventListener('click', () => openSettings());
  $$('[data-open-settings]').forEach((b) => b.addEventListener('click', () => openSettings(b.dataset.openSettings)));
  $('#btnSetupLater').addEventListener('click', () => { state.settings.setupDismissed = true; saveSettings(); updateSetupCard(); });

  // Ürün
  const fLink = $('#fLink');
  fLink.addEventListener('input', () => {
    const p = state.post;
    p.link = fLink.value.trim();
    const id = p.link ? detectStore(p.link, state.settings.stores) : null;
    if (id && id !== p.storeId) { p.storeId = id; if (!p.mobileTouched) p.mobileOnly = !!state.settings.stores[id].mobileOnly; $('#fMobile').checked = p.mobileOnly; renderStoreChips(); }
    updateAff();
    changed({ render: false });
  });
  fLink.addEventListener('change', () => setLink(fLink.value));
  fLink.addEventListener('paste', () => setTimeout(() => setLink(extractUrl(fLink.value) || fLink.value), 0));
  $('#btnPasteLink').addEventListener('click', pasteLink);
  $('#btnAffConvert').addEventListener('click', () => {
    const p = state.post, st = curStore();
    const conv = convertAffiliate(p.link, p.storeId, st, state.settings);
    if (conv) { p.link = conv; $('#fLink').value = conv; updateAff(); changed({ render: false }); toast('Destekli linke çevrildi.'); }
  });
  $('#btnAffOpen').addEventListener('click', () => {
    const p = state.post;
    if (p.link) window.open(p.link, '_blank', 'noopener');
    toast("Mağaza uygulamasında Paylaş'a bas ve Fırsat Stüdyosu'nu seç; destekli link buraya gelir.", { timeout: 9000 });
  });
  $('#btnAffPanel').addEventListener('click', async () => {
    const p = state.post, st = curStore();
    if (p.link) await copyText(p.link);
    if (st?.panel) window.open(st.panel, '_blank', 'noopener');
    toast('Ürün linki kopyalandı: panelde yapıştır, oluşan destekli linki kopyalayıp burada Yapıştır\'a bas.', { timeout: 10000 });
  });
  $('#storeChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    const p = state.post;
    p.storeId = p.storeId === b.dataset.id ? null : b.dataset.id;
    if (p.storeId && !p.mobileTouched) p.mobileOnly = !!state.settings.stores[p.storeId].mobileOnly;
    $('#fMobile').checked = p.mobileOnly;
    renderStoreChips();
    updateAff();
    changed();
  });
  $('#fName').addEventListener('input', (e) => {
    state.post.name = e.target.value;
    state.post.nameSrc = e.target.value.trim() ? 'user' : '';
    applyAutoTitles();
    adaptSoon();
    changed();
  });
  $('#btnFillLink').addEventListener('click', () => { if (state.fillCtrl) { state.fillCtrl.abort(); return; } fillFromLink(); });
  $('#btnFillShot').addEventListener('click', () => {
    if (!state.settings.apiKey) { needKey('Ekran görüntüsünden doldurmak için ücretsiz Gemini API anahtarı ekle.'); return; }
    $('#fileShot').click();
  });
  $('#fileShot').addEventListener('change', (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) fillFromShot(f); });

  // Fiyat
  const bindPrice = (id, key) => {
    const inp = $(id);
    inp.addEventListener('input', () => { state.post[key] = parsePrice(inp.value); if (key === 'price') state.post.priceSrc = 'user'; updateStamp(); updateMarket(); changed(); });
    inp.addEventListener('blur', () => { const n = state.post[key]; inp.value = n ? fmtPrice(n) : ''; if (key === 'price') fitPrice(); });
  };
  bindPrice('#fPrice', 'price');
  bindPrice('#fOld', 'old');
  bindPrice('#fMarket', 'market');
  $('#marketSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; state.post.marketType = b.dataset.v; updateMarket(); changed(); });
  $('#fTaksit').addEventListener('change', (e) => {
    state.post.taksit = +e.target.value || 0;
    $('#fPill').placeholder = state.post.taksit > 1 ? `Peşin Fiyatına ${state.post.taksit} Taksit!` : 'Örn. Sepette %10 İndirim!';
    changed();
  });
  $('#fLabel').addEventListener('change', (e) => { state.post.label = e.target.value; changed({ render: false }); });
  $('#fMobile').addEventListener('change', (e) => { state.post.mobileOnly = e.target.checked; state.post.mobileTouched = true; changed(); });

  // Satırlar
  $('#fHeadline').addEventListener('change', (e) => { state.post.headline = e.target.value; changed({ render: false }); });
  for (const listId of ['#linesHigh', '#linesCom']) {
    $(listId).addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.list == null) return;
      state.post[t.dataset.list][+t.dataset.i].t = t.value;
      changed({ render: false });
    });
    $(listId).addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (del) { state.post[del.dataset.list].splice(+del.dataset.i, 1); renderLines(); changed({ render: false }); return; }
      const emo = e.target.closest('.emo');
      if (emo) openEmoji(emo);
    });
  }
  const addLine = (list, item, sel) => {
    state.post[list].push({ e: item.e, t: item.t });
    renderLines();
    changed({ render: false });
    const inputs = $$(`${list === 'highs' ? '#linesHigh' : '#linesCom'} input`);
    const last = inputs[inputs.length - 1];
    if (last && sel) { const i = last.value.indexOf(sel); last.focus(); if (i >= 0) last.setSelectionRange(i, i + sel.length); }
  };
  $('#chipsHigh').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) addLine('highs', HIGH_CHIPS[+b.dataset.i]); });
  $('#chipsCom').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { const c = COM_CHIPS[+b.dataset.i]; addLine('coms', c, c.sel); } });
  $('#chipsSuggest').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    addLine('coms', { e: '😎', t: state.suggestions[+b.dataset.i] });
    state.suggestions.splice(+b.dataset.i, 1);
    renderSuggestions();
  });
  $('#btnSuggest').addEventListener('click', suggestComments);
  $('#emojiPop').addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]');
    if (!b || !state.emojiFor) return;
    const { list, i } = state.emojiFor;
    if (state.post[list]?.[i]) state.post[list][i].e = b.dataset.e;
    renderLines();
    changed({ render: false });
    try { $('#emojiPop').hidePopover(); } catch { /* yok */ }
  });

  // Görsel
  $('#engineSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) setEngine(b.dataset.v); });
  $('#sEngineSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) setEngine(b.dataset.v); });
  $('#sceneChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    const p = state.post;
    p.scene = b.dataset.id;
    p.recipe = adaptRecipe(p.recipe, p.scene, kindOf(), state.settings.recent, state.settings.personGender);
    p.recipeKind = kindOf();
    renderSceneChips();
    renderStyle();
    changed({ render: false });
  });
  $('#btnReroll').addEventListener('click', () => {
    const p = state.post;
    p.recipe = pickRecipe({ scene: p.scene, kind: kindOf(), recent: [p.recipe, ...state.settings.recent], gender: state.settings.personGender });
    p.recipeKind = kindOf();
    p.recipeTouched = false;
    renderStyle();
    changed({ render: false });
  });
  $('#styleSelects').addEventListener('change', (e) => {
    const d = e.target.dataset.dim;
    if (!d) return;
    state.post.recipe[d] = e.target.value;
    state.post.recipeTouched = true;
    renderStyle();
    changed({ render: false });
  });
  const bindText = (id, key, { render = true, after } = {}) => $(id).addEventListener('input', (e) => { state.post[key] = e.target.value; after?.(); changed({ render }); });
  bindText('#fT1', 't1', { after: () => { state.post.titlesAuto = false; } });
  bindText('#fT2', 't2', { after: () => { state.post.titlesAuto = false; } });
  bindText('#fPill', 'pill');
  bindText('#fStock', 'stock');
  bindText('#fCallout', 'callout');
  bindText('#fExtra', 'extra', { render: false });
  const bindCheck = (id, key) => $(id).addEventListener('change', (e) => { state.post[key] = e.target.checked; changed(); });
  bindCheck('#fUseMe', 'useMe');
  bindCheck('#fSearch', 'search');
  bindCheck('#fBadges', 'badges');
  bindCheck('#fChannel', 'channelMark');
  bindCheck('#fDisc', 'discBadge');
  bindCheck('#fOldImg', 'oldOnImg');
  bindCheck('#fMarketImg', 'marketOnImg');
  $('#fMarketImg').addEventListener('change', updateMarket);
  bindCheck('#fStrip', 'mobileStrip');
  $('#tagsMore').addEventListener('input', updateTagsCount);
  $('#tagsMore').addEventListener('change', updateTagsCount);
  $('#btnTitles').addEventListener('click', aiTitles);
  $('#modeSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; state.post.mode = b.dataset.v; updateModeHint(); changed(); });
  $('#aspectSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; state.post.aspect = b.dataset.v; setSeg('#aspectSeg', b.dataset.v); changed(); });
  $('#themeSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; state.post.theme = b.dataset.v; renderThemeSeg(); changed(); });
  // Görsel yerleşimi ve yazı boyutu kalıcı tercih: sonraki gönderilerde de aynı kalır
  const bindPref = (sel, key) => $(sel).addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    state.settings[key] = b.dataset.v; saveSettings(); setSeg(sel, b.dataset.v); changed();
  });
  bindPref('#fitSeg', 'bgFit');
  bindPref('#textSizeSeg', 'textSize');
  $('#prodThumbs').addEventListener('click', (e) => {
    const x = e.target.closest('.x');
    if (x) { state.post.prod.splice(+x.dataset.i, 1); renderProdThumbs(); changed(); return; }
    if (e.target.closest('[data-add]')) $('#fileProd').click();
  });
  $('#fileProd').addEventListener('change', (e) => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) addProductImages(fs); });
  $('#btnGen').addEventListener('click', onGenButton);
  $('#btnAddBg').addEventListener('click', () => $('#fileBg').click());
  $('#fileBg').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    await setBg(f, state.post.awaiting ? 'gemini' : 'own');
    toast('Görsel eklendi; yazılar ve fiyat basıldı.');
  });
  $('#btnPrompt').addEventListener('click', copyPrompt);
  $('#btnRefs').addEventListener('click', downloadRefs);

  // Önizleme
  $('#btnCancel').addEventListener('click', () => {
    state.abort?.abort(); state.fillCtrl?.abort();
    if (state.webJob) { const id = state.webJob.id; endWebJob(); N.extGeminiCancel(id); toast('İptal edildi.'); }
  });
  N.onExtEvent(onWebEvent);
  $('#btnRefine').addEventListener('click', () => {
    const v = $('#fRefine').value.trim(); if (!v) { $('#fRefine').focus(); return; }
    const run = webGemini() || !state.settings.apiKey ? generateWeb({ refine: v }) : generateImageApi({ refine: v });
    run.then((ok) => { if (ok) $('#fRefine').value = ''; });
  });
  $('#fRefine').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#btnRefine').click(); } });
  $('#btnUndoBg').addEventListener('click', () => {
    const p = state.post;
    if (!p.bgPrev.length) return;
    p.bg = p.bgPrev.shift();
    saveDraft();
    updateBgTools();
    renderNow();
  });
  $('#btnClearBg').addEventListener('click', () => {
    const p = state.post;
    if (!p.bg) return;
    p.bgPrev = [p.bg, ...p.bgPrev].slice(0, 4);
    p.bg = null;
    p.bgSource = null;
    saveDraft();
    updateBgTools();
    renderNow();
  });
  $$('.tabs [data-cap]').forEach((b) => b.addEventListener('click', () => { state.capTab = b.dataset.cap; $('#capEditWrap').hidden = true; $('#btnEditCap').textContent = 'Düzenle'; updateCaption(); }));
  $('#btnEditCap').addEventListener('click', () => {
    const w = $('#capEditWrap');
    w.hidden = !w.hidden;
    $('#btnEditCap').textContent = w.hidden ? 'Düzenle' : 'Bitti';
    if (!w.hidden) { $('#capEdit').value = captionFor(state.capTab); $('#capEdit').focus(); }
  });
  $('#capEdit').addEventListener('input', (e) => {
    if (state.capTab === 'wa') state.post.capWA = e.target.value; else state.post.capIG = e.target.value;
    $('#capView').innerHTML = captionHTML(e.target.value, state.capTab);
    $('#capManual').hidden = false;
    $('#btnCapAuto').hidden = false;
    saveDraft();
  });
  $('#btnCapAuto').addEventListener('click', () => {
    if (state.capTab === 'wa') state.post.capWA = null; else state.post.capIG = null;
    $('#capEdit').value = captionFor(state.capTab);
    updateCaption();
    saveDraft();
  });
  $('#btnShareWA').addEventListener('click', shareWA);
  $('#btnShareIG').addEventListener('click', shareIG);
  $('#btnCopyText').addEventListener('click', async () => { const ok = await copyText(captionFor(state.capTab)); toast(ok ? 'Metin kopyalandı.' : 'Kopyalanamadı.'); });
  $('#btnCopyImg').addEventListener('click', async () => {
    try {
      const ok = await copyImage(state.composer.toBlob('image/png'));
      toast(ok ? "Görsel panoda. WhatsApp Web'de Ctrl+V ile yapıştır." : "Bu tarayıcı görsel kopyalamayı desteklemiyor; İndir'i kullan.");
    } catch { toast("Görsel kopyalanamadı; İndir'i kullan.", { kind: 'err' }); }
  });
  $('#btnDownload').addEventListener('click', async () => { downloadBlob(await exportBlob(), fileName()); saveHistory().catch(() => {}); });

  // Eylem çubuğu
  $$('[data-action="primary"]').forEach((b) => b.addEventListener('click', onPrimary));
  $$('.panes [data-pane]').forEach((b) => b.addEventListener('click', () => showPane(b.dataset.pane)));

  // Ayarlar
  const dlgS = $('#dlgSettings');
  dlgS.addEventListener('close', onSettingsClosed);
  $('#btnConnect').addEventListener('click', connect);
  $('#sKey').addEventListener('change', (e) => { state.settings.apiKey = e.target.value.trim(); saveSettings(); updateEngine(); });
  $('#sImgModel').addEventListener('change', (e) => { state.settings.imageModel = e.target.value; saveSettings(); });
  $('#sTxtModel').addEventListener('change', (e) => { state.settings.textModel = e.target.value; saveSettings(); });
  $('#btnSpeed').addEventListener('click', speedTest);
  $('#sHandoff').addEventListener('change', (e) => { state.settings.handoffChoice = e.target.value; saveSettings(); });
  $('#sWebGemini').addEventListener('change', (e) => { state.settings.webGemini = e.target.value; saveSettings(); updateEngine(); updateCTA(); updateBgTools(); });
  $('#btnChannelLogo').addEventListener('click', () => $('#fileChannelLogo').click());
  $('#fileChannelLogo').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !isImageFile(f)) return;
    state.settings.channelLogo = f.size > 1500000 ? await normalizeImage(f, { max: 800, keepAlpha: true }) : f;
    state.settings.channelLogoSet = true;
    saveSettings(); renderChannelLogo(); syncForm(); renderNow();
    toast('Kanal logosu değişti.');
  });
  $('#btnChannelLogoDel').addEventListener('click', () => {
    const eski = state.settings.channelLogo;
    state.settings.channelLogo = null; state.settings.channelLogoSet = true;
    saveSettings(); renderChannelLogo(); syncForm(); renderNow();
    toast('Kanal logosu kaldırıldı.', { action: { label: 'Geri al', fn: () => { state.settings.channelLogo = eski; saveSettings(); renderChannelLogo(); syncForm(); renderNow(); } } });
  });
  $('#btnGeminiChatReset').addEventListener('click', async () => {
    const eski = state.settings.geminiChat;
    // sifir: eklenti eski sohbeti adıyla da aramasın, yeni bir sohbet açsın
    state.settings.geminiChat = { url: '', ad: '', sifir: true };
    saveSettings(); renderGeminiChat();
    await N.extGeminiChatReset();
    toast(`Sonraki görsel yeni bir "${N.GEMINI_CHAT_TITLE}" sohbetinde oluşacak. Eski sohbet Gemini'de duruyor.`, { timeout: 6000, action: { label: 'Geri al', fn: () => { state.settings.geminiChat = eski; saveSettings(); renderGeminiChat(); } } });
  });
  $('#sWaTarget').addEventListener('change', (e) => { state.settings.waTarget = e.target.value; saveSettings(); });
  $('#sSize').addEventListener('change', (e) => { state.settings.imageSize = e.target.value; saveSettings(); });
  $('#sResolver').addEventListener('change', (e) => setResolver(e.target.value));
  $('#btnReaderTest').addEventListener('click', () => {
    const link = $('#sResolverTry').value.trim();
    if (!/^https?:\/\//i.test(link)) { toast('Önce denenecek linki yapıştır.'); $('#sResolverTry').focus(); return; }
    traceReader(link);
  });
  $('#btnResolverTest').addEventListener('click', () => setResolver($('#sResolver').value));
  $('#btnResolverCode').addEventListener('click', async () => {
    const s = state.settings;
    let key = '';
    try { key = new URL(s.resolverUrl).searchParams.get('k') || ''; } catch { /* adres yok */ }
    if (!key) { if (!s.resolverDraftKey) s.resolverDraftKey = R.newKey(); key = s.resolverDraftKey; }
    if (key !== s.resolverDraftKey) s.resolverDraftKey = key;
    saveSettings();
    await copyText(R.scriptCode(key));
    toast('Kod kopyalandı. script.new\'de her şeyi silip yapıştır.', { timeout: 7000 });
  });
  $('#btnResolverShare').addEventListener('click', async () => {
    const s = state.settings;
    if (!s.resolverUrl) { toast('Önce çözücü adresini ekle.'); return; }
    await copyText(`${location.origin}${location.pathname}#cozucu=${encodeURIComponent(s.resolverUrl)}`);
    toast('Kurulum linki kopyalandı. Diğer cihazda açınca çözücü kendiliğinden eklenir.', { timeout: 8000 });
  });
  $('#sPersonGender').addEventListener('change', (e) => {
    const s = state.settings, p = state.post;
    s.personGender = e.target.value;
    saveSettings();
    p.recipe = adaptRecipe(p.recipe, p.scene, kindOf(), s.recent, s.personGender);
    renderStyle();
    saveDraft();
  });
  $('#sHeadlines').addEventListener('input', (e) => { state.settings.headlines = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); saveSettings(); });
  $('#sIgLink').addEventListener('input', (e) => { state.settings.igLinkLine = e.target.value; saveSettings(); });
  $('#sIgKeepLink').addEventListener('change', (e) => { state.settings.igKeepLink = e.target.checked; saveSettings(); });
  $('#sIgBold').addEventListener('change', (e) => { state.settings.igBold = e.target.checked; saveSettings(); });
  $('#sTags').addEventListener('input', (e) => { state.settings.igHashtags = e.target.value; saveSettings(); });
  $('#sBanner').addEventListener('input', (e) => { state.settings.bannerColor = e.target.value; saveSettings(); });
  $('#sExport').addEventListener('change', (e) => { state.settings.exportType = e.target.value; saveSettings(); });
  $('#sRotateTheme').addEventListener('change', (e) => { state.settings.rotateTheme = e.target.checked; saveSettings(); });
  $('#sBackupKey').addEventListener('change', (e) => { state.settings.backupKey = e.target.checked; saveSettings(); });
  $('#filePerson').addEventListener('change', async (e) => {
    const fs = [...(e.target.files || [])].filter(isImageFile);
    e.target.value = '';
    for (const f of fs) {
      if (state.settings.person.length >= 4) break;
      try { state.settings.person.push(await normalizeImage(f, { max: 1280 })); } catch { state.settings.person.push(f); }
    }
    saveSettings();
    renderPersonThumbs();
    renderStyle();
  });
  $('#fileStyle').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { state.settings.style = await normalizeImage(f, { max: 1280 }); } catch { state.settings.style = f; }
    saveSettings();
    renderPersonThumbs();
  });
  const storeWrap = $('#storeSettings');
  const onStoreField = (e) => {
    const t = e.target;
    const id = t.dataset.store, key = t.dataset.sf;
    if (!id || !key) return;
    const s = state.settings, st = s.stores[id];
    if (key === 'amazonTag') s.amazonTag = t.value.trim();
    else if (['hosts', 'affHosts', 'affMarks'].includes(key)) st[key] = t.value.split(',').map((x) => x.trim()).filter(Boolean);
    else if (key === 'mobileOnly') st.mobileOnly = t.checked;
    else st[key] = t.value;
    if (key === 'color' || key === 'name') { const sum = t.closest('details')?.querySelector('summary'); if (sum) { sum.querySelector('.dot').style.setProperty('--c', st.color); sum.children[1].textContent = st.name; } }
    saveSettings();
  };
  storeWrap.addEventListener('input', onStoreField);
  storeWrap.addEventListener('change', onStoreField);
  storeWrap.addEventListener('click', (e) => {
    const add = e.target.closest('[data-logo]');
    const del = e.target.closest('[data-logo-del]');
    if (del) { state.settings.stores[del.dataset.store][del.dataset.logoDel] = null; saveSettings(); const open = del.closest('details').dataset.id; renderStoreSettings(); $(`.store-set[data-id="${open}"]`).open = true; return; }
    if (!add) return;
    const inp = el('input', { type: 'file', accept: 'image/*' });
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0];
      if (!f) return;
      let b = f;
      try { b = await normalizeImage(f, { max: 900, keepAlpha: true }); } catch { /* olduğu gibi */ }
      state.settings.stores[add.dataset.store][add.dataset.logo] = b;
      saveSettings();
      const open = add.dataset.store;
      renderStoreSettings();
      $(`.store-set[data-id="${open}"]`).open = true;
    });
    inp.click();
  });
  $('#btnExport').addEventListener('click', exportBackup);
  $('#btnImport').addEventListener('click', () => $('#fileImport').click());
  $('#btnLogoDefaults').addEventListener('click', async () => {
    const n = await applyBundledLogos({ force: true });
    renderStoreSettings();
    await renderNow();
    toast(n ? `${n} logo eklendi.` : 'Eksik logo yok.');
  });
  $('#fileImport').addEventListener('change', (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importBackup(f); });
  $('#btnUpdate').addEventListener('click', async () => {
    state.updateRequested = true;
    try {
      await state.swReg?.update();
      if (state.swReg?.waiting) { toast('Güncelleniyor…'); state.applyUpdate?.(); }
      else toast(state.swReg?.installing ? 'Yeni sürüm indiriliyor; bitince uygulama kendini yeniler.' : `En güncel sürümü kullanıyorsun (${APP_VERSION}).`);
    } catch { toast('Güncelleme kontrol edilemedi.'); }
  });

  // Pencereler
  $$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  $$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
  $('#dlgHistory').addEventListener('close', () => revokeUrls('hist'));
  $('#dlgImg').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-choice]');
    if (!b) return;
    const blob = state.pendingImg;
    $('#dlgImg').close();
    state.pendingImg = null;
    if (!blob) return;
    if (b.dataset.choice === 'bg') { await setBg(blob, state.post.awaiting ? 'gemini' : 'own'); toast('Arka plan eklendi.'); }
    else if (b.dataset.choice === 'prod') addProductImages([blob]);
    else if (b.dataset.choice === 'shot') { showPane('edit'); fillFromShot(blob); }
  });

  // Yapıştır ve sürükle-bırak
  document.addEventListener('paste', async (e) => {
    if (document.querySelector('dialog[open]')) return;
    const items = [...(e.clipboardData?.items || [])];
    const img = items.find((i) => i.kind === 'file' && i.type.startsWith('image/'));
    if (img) {
      e.preventDefault();
      const f = img.getAsFile();
      if (!f) return;
      const p = state.post;
      if (p.awaiting && !p.bg) { await setBg(f, 'gemini'); toast('Gemini görseli eklendi.'); } else chooseImageUse(f);
      return;
    }
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    const t = e.clipboardData?.getData('text') || '';
    const url = extractUrl(t);
    if (url) {
      e.preventDefault();
      setLink(url);
      const hint = cleanShareText(t, url);
      if (hint && (!state.post.name || state.post.nameSrc === 'url')) { state.post.name = hint; state.post.nameSrc = 'share'; $('#fName').value = hint; applyAutoTitles(true); changed(); }
    }
  });
  document.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  document.addEventListener('drop', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  const zone = (node, onFiles, cls = 'drag', hint) => {
    node.addEventListener('dragover', (e) => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); node.classList.add(cls); if (hint) hint.hidden = false; });
    node.addEventListener('dragleave', (e) => { if (e.target === node || !node.contains(e.relatedTarget)) { node.classList.remove(cls); if (hint) hint.hidden = true; } });
    node.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      node.classList.remove(cls);
      if (hint) hint.hidden = true;
      const fs = [...(e.dataTransfer?.files || [])].filter(isImageFile);
      if (fs.length) onFiles(fs);
    });
  };
  zone($('#canvasWrap'), async (fs) => { await setBg(fs[0], state.post.awaiting ? 'gemini' : 'own'); toast('Arka plan eklendi.'); }, 'drag', $('#dropHint'));
  zone($('#prodThumbs'), (fs) => addProductImages(fs));
  zone($('#editor'), (fs) => chooseImageUse(fs[0]), 'drag-editor');

  // Klavye
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onPrimary(); }
  });
  window.addEventListener('pagehide', () => { saveDraft.flush(); saveSettings.flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { saveDraft.flush(); saveSettings.flush(); } else updateCTA(); });
}

// ---------- Başlat
async function init() {
  try { state.settings = mergeSettings(await kvGet('settings')); } catch { state.settings = defaultSettings(); }
  await applyBundledLogos();
  await applyChannelLogo();
  let draft = null;
  try { draft = await kvGet('draft'); } catch { /* yok */ }
  state.post = draft ? normalizePost(draft) : newPost();
  state.composer = new Composer($('#cv'));
  const pop = $('#emojiPop');
  pop.replaceChildren(...EMOJIS.map((e) => el('button', { type: 'button', 'data-e': e, 'aria-label': e }, e)));
  renderQuickChips();
  bindEvents();
  syncForm();
  await loadFonts().catch(() => {});
  await renderNow();
  await handleLaunch();
  registerSW();
  resumeWebJob();
  setupInstall();
  updateSetupCard();
  extUpdateHint();
  refreshModelsIfStale();
  navigator.storage?.persist?.().catch(() => {});
  document.documentElement.dataset.ready = '1';
}
init().catch((e) => {
  console.error(e);
  toast(`Uygulama başlatılamadı: ${e.message}`, { kind: 'err', timeout: 0 });
});
