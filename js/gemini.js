// Gemini API istemcisi (tarayıcıdan doğrudan, anahtar yalnızca bu cihazda)
import { b64ToBlob } from './img.js';

const API = 'https://generativelanguage.googleapis.com';
export const IMAGE_FALLBACKS = ['gemini-nano-banana-2.1', 'gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-2.5-flash-image'];
export const TEXT_FALLBACKS = ['gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];
// Ücretsiz katmanda web araması yalnızca Gemini 2.x modellerinde var
const GROUNDED_FALLBACKS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];

export class GeminiError extends Error {
  constructor(code, message, info = {}) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
    this.info = info;
  }
}

const sleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new GeminiError('cancelled', 'İşlem iptal edildi.')); }, { once: true });
});

function toError(status, json, raw, kind = 'text') {
  const e = json?.error || {};
  const full = String(e.message || raw || '');
  const msg = full.slice(0, 500);
  const low = full.toLowerCase();
  const det = Array.isArray(e.details) ? e.details : [];
  const delay = det.find((d) => /RetryInfo/.test(d?.['@type'] || ''))?.retryDelay || low.match(/retry in ([\d.]+)\s*s/)?.[1];
  const info = { status, msg, apiStatus: e.status, retryMs: delay ? Math.round(parseFloat(delay) * 1000) || 0 : 0 };
  if ((status === 400 && /api key not valid|api_key_invalid/.test(low)) || (status === 403 && /api key/.test(low))) {
    return new GeminiError('auth', 'API anahtarı geçersiz ya da reddedildi. Ayarlar\'dan anahtarı kontrol et.', info);
  }
  if (status === 401 || status === 403) return new GeminiError('auth', `Bu anahtarın bu işleme izni yok: ${msg}`, info);
  if (status === 404) return new GeminiError('model', 'Model bulunamadı ya da bu işlemi desteklemiyor.', info);
  if (status === 429) {
    const zero = /limit:\s*0(?![\d.])/.test(low) || det.some((d) => (d?.violations || []).some((v) => String(v?.quotaValue ?? '') === '0'));
    if (zero || /prepay|credits? (are |is )?(depleted|exhausted)|billing (is )?not enabled|enable billing/.test(low)) {
      info.zero = true;
      return new GeminiError('billing', kind === 'image'
        ? 'Bu model için kota yok: Gemini API\'de görsel üretimi ücretsiz katmanda kapalı. AI Studio\'da faturalandırmayı aç ya da görseli Gemini uygulamasında oluştur.'
        : 'Bu model ya da web araması için ücretsiz kota yok.', info);
    }
    return new GeminiError('rate', 'Gemini istek sınırına ulaşıldı. Biraz bekleyip tekrar dene.', info);
  }
  if (status === 400 && /location is not supported|user location/.test(low)) return new GeminiError('region', 'Gemini API bu konumda kullanılamıyor.', info);
  if (status >= 500) return new GeminiError('server', 'Gemini şu an yoğun ya da geçici bir sorun var. Birazdan tekrar dene.', info);
  return new GeminiError('bad_request', `Gemini isteği kabul etmedi: ${msg || status}`, info);
}

async function request(path, { key, body, method = 'POST', signal, timeout = 120000, kind = 'text' }) {
  if (!key) throw new GeminiError('auth', 'Gemini API anahtarı girilmemiş.');
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
  try {
    let res;
    try {
      res = await fetch(API + path, {
        method,
        headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
        cache: 'no-store',
      });
    } catch {
      if (signal?.aborted) throw new GeminiError('cancelled', 'İşlem iptal edildi.');
      if (timedOut) throw new GeminiError('timeout', kind === 'image' ? 'Gemini zamanında yanıt vermedi. Tekrar dene ya da daha düşük çözünürlük seç.' : 'Gemini zamanında yanıt vermedi.');
      throw new GeminiError('network', 'Gemini\'ye ulaşılamadı. İnternet bağlantını kontrol et.');
    }
    const raw = await res.text();
    let json = null;
    try { json = raw ? JSON.parse(raw) : {}; } catch { json = null; }
    if (!res.ok) throw toError(res.status, json, raw, kind);
    return json || {};
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function withRetry(fn, { tries = 3, onStatus, signal, deadline = 0 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) {
      last = e;
      const retriable = e instanceof GeminiError && ['server', 'rate', 'network'].includes(e.code);
      if (!retriable || i === tries - 1) throw e;
      const wait = Math.max([2500, 7000, 15000][i], e.info?.retryMs || 0);
      if (wait > 20000 || (deadline && Date.now() + wait > deadline - 5000)) throw e;
      onStatus?.(`${e.code === 'rate' ? 'Sınıra takıldı' : 'Bağlantı sorunu'}; ${Math.round(wait / 1000)} sn sonra yeniden deneniyor (${i + 2}/${tries})…`);
      await sleep(wait, signal);
    }
  }
  throw last;
}

// ---------- Model keşfi
const version = (id) => { const m = id.match(/(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
function scoreImage(id) {
  let s = version(id) * 10;
  if (/nano-banana/.test(id)) s += 300;
  else if (/pro-image/.test(id)) s += 200;
  else if (/flash-lite-image/.test(id)) s += 60;
  else if (/flash-image/.test(id)) s += 150;
  if (/preview|exp/.test(id)) s -= 5;
  return s;
}
function scoreText(id) {
  let s = version(id) * 10;
  if (/flash-lite/.test(id)) s += 1; else if (/flash/.test(id)) s += 5; else if (/pro/.test(id)) s += 2;
  if (/latest/.test(id)) s += 4;
  if (/preview/.test(id)) s -= 0.5;
  if (/exp|thinking|\d{2}-\d{2}/.test(id)) s -= 3;
  return s;
}
export async function listModels(key) {
  const out = [];
  let pageToken = '';
  for (let i = 0; i < 5; i++) {
    const q = new URLSearchParams({ pageSize: '1000' });
    if (pageToken) q.set('pageToken', pageToken);
    const j = await request(`/v1beta/models?${q}`, { key, method: 'GET', timeout: 25000 });
    for (const m of j.models || []) out.push({ id: String(m.name || '').replace(/^models\//, ''), name: m.displayName || '', methods: m.supportedGenerationMethods || [] });
    pageToken = j.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}
export function classifyModels(models) {
  const gen = models.filter((m) => !m.methods.length || m.methods.includes('generateContent'));
  const isImage = (id) => /image|banana/i.test(id) && !/^imagen|embedding|veo/i.test(id);
  const isText = (id) => /^gemini/i.test(id) && !/image|banana|tts|audio|live|embedding|robotics|computer-use|native|veo|lyria|learnlm|aqa|gemma|search|deep-research/i.test(id);
  const image = gen.filter((m) => isImage(m.id)).sort((a, b) => scoreImage(b.id) - scoreImage(a.id));
  const text = gen.filter((m) => isText(m.id)).sort((a, b) => scoreText(b.id) - scoreText(a.id));
  const pick = (m) => ({ id: m.id, name: m.name });
  return { image: image.map(pick), text: text.map(pick) };
}

function imageCaps(id) {
  const lite = /lite/.test(id);
  const legacy = /^gemini-2\.[05]/.test(id);
  return {
    size: !legacy && !lite,
    imageSearch: !lite && (/nano-banana/.test(id) || /3\.1-flash-image/.test(id)),
    webSearch: !lite && !legacy,
  };
}

// ---------- Yanıt ayrıştırma
function parseGrounding(c) {
  const g = c?.groundingMetadata;
  if (!g) return null;
  const links = [];
  const seen = new Set();
  for (const ch of g.groundingChunks || []) {
    const w = ch.web || ch.image || ch.retrievedContext || {};
    const uri = w.uri || w.sourceUri || w.image_uri;
    if (uri && !seen.has(uri)) { seen.add(uri); links.push({ uri, title: w.title || w.domain || (() => { try { return new URL(uri).hostname; } catch { return uri; } })() }); }
  }
  return { html: g.searchEntryPoint?.renderedContent || '', links: links.slice(0, 8) };
}
function deepFindImage(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;
  let found = null;
  const visit = (o, d) => {
    if (!o || typeof o !== 'object' || d > 8) return;
    if (Array.isArray(o)) { o.forEach((x) => visit(x, d + 1)); return; }
    const inl = o.inlineData || o.inline_data;
    if (inl?.data && !o.thought) found = { b64: inl.data, mime: inl.mimeType || inl.mime_type || 'image/png' };
    else if (o.type === 'image' && typeof o.data === 'string' && o.data.length > 200 && !o.thought) found = { b64: o.data, mime: o.mime_type || o.mimeType || 'image/png' };
    for (const v of Object.values(o)) if (v && typeof v === 'object') visit(v, d + 1);
  };
  visit(obj, depth);
  return found;
}
function parseImage(json) {
  const cand = json?.candidates?.[0];
  const parts = cand?.content?.parts || [];
  let img = null;
  const texts = [];
  for (const p of parts) {
    const d = p.inlineData || p.inline_data;
    if (d?.data && !p.thought) img = { b64: d.data, mime: d.mimeType || d.mime_type || 'image/png' };
    else if (typeof p.text === 'string' && !p.thought) texts.push(p.text);
  }
  if (!img) img = deepFindImage(json);
  const text = texts.join('\n').trim();
  if (!img) {
    const block = json?.promptFeedback?.blockReason;
    const fr = cand?.finishReason || '';
    if (block || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION/i.test(fr)) {
      throw new GeminiError('blocked', `Gemini bu görseli üretmedi (${block || fr}). İsteği ya da referans görselleri değiştirip tekrar dene.${text ? ` Gemini notu: ${text.slice(0, 200)}` : ''}`, { fr, block });
    }
    throw new GeminiError('noimage', `Gemini görsel döndürmedi.${text ? ` Yanıtı: ${text.slice(0, 240)}` : ' Tekrar dene.'}`, { fr });
  }
  return { blob: b64ToBlob(img.b64, img.mime), mime: img.mime, text, grounding: parseGrounding(cand) };
}
function parseText(json) {
  const cand = json?.candidates?.[0];
  const parts = cand?.content?.parts || [];
  const text = parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
  if (!text) {
    const block = json?.promptFeedback?.blockReason || cand?.finishReason;
    throw new GeminiError('noimage', `Gemini boş yanıt döndürdü${block ? ` (${block})` : ''}. Tekrar dene.`);
  }
  return { text, grounding: parseGrounding(cand) };
}

export function parseJSONLoose(text) {
  if (!text) return null;
  const t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  const firsts = ['{', '['].map((c) => t.indexOf(c)).filter((i) => i >= 0);
  if (!firsts.length) return null;
  const first = Math.min(...firsts);
  const close = t[first] === '{' ? '}' : ']';
  const last = t.lastIndexOf(close);
  if (last < first) return null;
  let s = t.slice(first, last + 1);
  try { return JSON.parse(s); } catch { /* düzeltmeyi dene */ }
  s = s.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"');
  try { return JSON.parse(s); } catch { return null; }
}

// ---------- Görsel üretimi
async function generateImageWith(model, { key, prompt, refs, aspect, size, search, signal, onStatus }) {
  const parts = [{ text: prompt }];
  for (const r of refs) {
    if (r.label) parts.push({ text: r.label });
    parts.push({ inline_data: { mime_type: r.mime, data: r.b64 } });
  }
  const caps = imageCaps(model);
  const gc = { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: aspect } };
  if (caps.size && size) gc.imageConfig.imageSize = size;
  let tools = null;
  if (search && caps.imageSearch) tools = [{ google_search: { searchTypes: { webSearch: {}, imageSearch: {} } } }];
  else if (search && caps.webSearch) tools = [{ google_search: {} }];
  const contents = [{ role: 'user', parts }];
  const variants = [{ contents, generationConfig: gc, ...(tools ? { tools } : {}) }];
  if (tools) variants.push({ contents, generationConfig: gc });
  variants.push({ contents, generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: aspect } } });
  let lastErr;
  const seen = new Set();
  for (const body of variants) {
    const sig = JSON.stringify({ t: !!body.tools, g: body.generationConfig });
    if (seen.has(sig)) continue;
    seen.add(sig);
    try {
      const json = await withRetry(() => request(`/v1beta/models/${encodeURIComponent(model)}:generateContent`, { key, body, signal, timeout: 240000, kind: 'image' }), { onStatus, signal });
      return { ...parseImage(json), model };
    } catch (e) {
      lastErr = e;
      if (e.code === 'bad_request') { onStatus?.('Ayarlar sadeleştirilip yeniden deneniyor…'); continue; }
      throw e;
    }
  }
  throw lastErr;
}

export async function generateImage(opts) {
  const chain = [opts.model, ...IMAGE_FALLBACKS.filter((m) => m !== opts.model)].filter(Boolean);
  let lastErr;
  for (let i = 0; i < chain.length; i++) {
    try { return await generateImageWith(chain[i], opts); } catch (e) {
      lastErr = e;
      if (e.code === 'model' && i < chain.length - 1) { opts.onStatus?.(`${chain[i]} kullanılamadı, ${chain[i + 1]} deneniyor…`); continue; }
      throw e;
    }
  }
  throw lastErr;
}

// ---------- Metin üretimi (ürün bilgisi, yorum, başlık)
// Hız için: düşünme kapalı/düşük, birkaç yol AYNI ANDA denenir, geçerli ilk yanıt kazanır, diğerleri iptal edilir.
function thinkingFor(m) {
  if (/lite/.test(m)) return null; // Lite modeller zaten neredeyse hiç düşünmez
  if (/^gemini-3/.test(m) || /^gemini-(flash|pro)-latest$/.test(m)) return { thinkingLevel: 'low' };
  if (/^gemini-2\.5-flash(-preview[\w-]*)?$/.test(m)) return { thinkingBudget: 0 };
  return null;
}
const toolKey = (t) => (t || []).map((x) => Object.keys(x)[0]).sort().join('+');
// Bu oturumda ücretsiz kotası hiç olmadığı (limit: 0) görülen model + araç birleşimleri: bir daha boşuna denenmez
const noQuota = new Set();
const cancelled = () => new GeminiError('cancelled', 'İşlem iptal edildi.');
const GO_ON = ['billing', 'rate', 'bad_request', 'model', 'noimage', 'server', 'timeout', 'unreadable', 'cancelled'];
const ERR_RANK = ['auth', 'region', 'network', 'unreadable', 'timeout', 'billing', 'rate', 'server', 'model', 'bad_request', 'noimage'];

function planText(primary, tools, requireUrl, prefer = []) {
  const out = [];
  const add = (m, t) => {
    if (!m || noQuota.has(`${m}|${toolKey(t)}`)) return;
    if (!out.some(([a, b]) => a === m && toolKey(b) === toolKey(t))) out.push([m, t]);
  };
  if (tools) {
    add(primary, tools);
    // Ücretsiz katmanda web araması Gemini 2.5 Flash ailesinde açık
    for (const m of GROUNDED_FALLBACKS) add(m, tools);
    const urlOnly = tools.filter((t) => t.url_context);
    if (urlOnly.length && urlOnly.length < tools.length) add(primary, urlOnly);
    if (!requireUrl) add(primary, null);
  } else {
    add(primary, null);
    for (const m of prefer) add(m, null); // hızlı (lite) modeller ilk dalgada yarışsın
    for (const m of TEXT_FALLBACKS) add(m, null);
  }
  if (!out.length) out.push([primary, tools]);
  return out;
}

async function textAttempt(m, t, { key, parts, signal, timeoutFor, requireUrl, accept }) {
  let thinking = thinkingFor(m);
  for (let pass = 0; pass < 2; pass++) {
    try {
      const body = { contents: [{ role: 'user', parts }], ...(t ? { tools: t } : {}), ...(thinking ? { generationConfig: { thinkingConfig: thinking } } : {}) };
      const json = await request(`/v1beta/models/${encodeURIComponent(m)}:generateContent`, { key, body, signal, timeout: timeoutFor() });
      const res = parseText(json);
      if (requireUrl && t?.some((x) => x.url_context)) {
        const cand = json?.candidates?.[0];
        const meta = cand?.urlContextMetadata?.urlMetadata || cand?.url_context_metadata?.url_metadata || [];
        const read = meta.some((u) => /SUCCESS/i.test(u?.urlRetrievalStatus || u?.url_retrieval_status || ''));
        if (!read && !(res.grounding?.links?.length > 0)) throw new GeminiError('unreadable', 'Gemini bu linki açamadı.');
      }
      if (accept) {
        const data = accept(res);
        if (!data) throw new GeminiError('unreadable', 'Gemini ürünü doğrulayamadı.');
        res.data = data;
      }
      return { ...res, model: m };
    } catch (e) {
      if (pass === 0 && thinking && e.code === 'bad_request' && /thinking/i.test(e.info?.msg || '')) { thinking = null; continue; }
      if (e.code === 'billing' && e.info?.zero) noQuota.add(`${m}|${toolKey(t)}`);
      throw e;
    }
  }
  throw new GeminiError('bad_request', 'Gemini isteği kabul etmedi.');
}

// Aynı anda başlatır; ilk başarılı yanıtı döndürür, kalanları iptal eder. Hepsi başarısızsa hata dizisiyle reddeder.
function race(batch, opts) {
  return new Promise((resolve, reject) => {
    const ctrls = batch.map(() => new AbortController());
    const stopAll = () => ctrls.forEach((c) => c.abort());
    opts.signal?.addEventListener('abort', stopAll, { once: true });
    const finish = () => opts.signal?.removeEventListener('abort', stopAll);
    const errs = [];
    let left = batch.length, done = false;
    batch.forEach(([m, t], k) => {
      textAttempt(m, t, { ...opts, signal: ctrls[k].signal }).then((res) => {
        if (done) return;
        done = true;
        ctrls.forEach((c, j) => { if (j !== k) c.abort(); });
        finish();
        resolve(res);
      }, (e) => {
        errs[k] = e;
        if (--left === 0 && !done) { done = true; finish(); reject(errs); }
      });
    });
  });
}

// parallel: aynı anda kaç yol denensin; accept(res): yanıtı doğrula ve ayrıştırılmış veriyi döndür (yoksa geçersiz say)
// budget: toplam süre sınırı (ms), timeout: tek istek sınırı (ms)
export async function generateText({ key, model, parts, tools = null, signal, onStatus, timeout = 20000, budget = 0, requireUrl = false, accept = null, parallel = 2, prefer = [] }) {
  if (!key) throw new GeminiError('auth', 'Gemini API anahtarı girilmemiş.');
  const t0 = Date.now();
  const attempts = planText(model || TEXT_FALLBACKS[0], tools, requireUrl, prefer);
  const deadline = Date.now() + (budget || timeout * 2);
  const remaining = () => deadline - Date.now();
  const timeoutFor = () => Math.max(3000, Math.min(timeout, remaining()));
  const errs = [];
  for (let i = 0, wave = 0; i < attempts.length; wave++) {
    if (signal?.aborted) throw cancelled();
    if (wave > 0 && remaining() < 5000) break;
    const batch = attempts.slice(i, i + Math.max(1, parallel));
    i += batch.length;
    if (wave > 0) onStatus?.('Başka bir yolla deneniyor…');
    try {
      return await race(batch, { key, parts, signal, timeoutFor, requireUrl, accept });
    } catch (list) {
      if (signal?.aborted) throw cancelled();
      const real = (Array.isArray(list) ? list : [list]).filter((e) => e && e.code !== 'cancelled');
      errs.push(...real);
      // Hepsi kesin bir nedenle düştüyse (anahtar, bağlantı, bölge) sonraki dalga da düşer: hemen bildir
      if (real.length && real.every((e) => !GO_ON.includes(e.code))) throw real.find((e) => e.code === 'auth') || real[0];
    }
  }
  const tried = [...new Set(attempts.slice(0, Math.max(1, parallel) * 2).map(([m]) => m))].join(', ');
  for (const c of ERR_RANK) {
    const e = errs.find((x) => x.code === c);
    if (!e) continue;
    if (c === 'timeout') e.message = `Gemini ${Math.round((Date.now() - t0) / 1000)} sn içinde yanıt vermedi (${tried}). Ayarlar → Gemini → Hız testi ile en hızlı modeli seç.`;
    throw e;
  }
  throw errs[0] || new GeminiError('timeout', 'Gemini zamanında yanıt vermedi.');
}

// Her modele kısa bir istek atıp süresini ölçer (Ayarlar → Hız testi)
export async function speedTest({ key, models, timeout = 30000 }) {
  const parts = [{ text: 'Yalnızca "tamam" yaz.' }];
  return Promise.all(models.map(async (m) => {
    const t0 = Date.now();
    try {
      const thinking = thinkingFor(m);
      const body = { contents: [{ role: 'user', parts }], ...(thinking ? { generationConfig: { thinkingConfig: thinking } } : {}) };
      try {
        await request(`/v1beta/models/${encodeURIComponent(m)}:generateContent`, { key, body, timeout });
      } catch (e) {
        if (!(thinking && e.code === 'bad_request')) throw e;
        await request(`/v1beta/models/${encodeURIComponent(m)}:generateContent`, { key, body: { contents: body.contents }, timeout });
      }
      return { model: m, ms: Date.now() - t0, ok: true };
    } catch (e) {
      return { model: m, ms: Date.now() - t0, ok: false, code: e.code, msg: e.message };
    }
  }));
}
