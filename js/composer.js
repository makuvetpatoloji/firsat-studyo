// Paylaşım görselini canvas üzerinde birleştirir: arka plan + alt bant + fiyat + rozetler
import { fmtPrice, discount, pillText, trUpper, str } from './format.js';
import { compareLine } from './caption.js';

export const SIZES = { '1:1': [1440, 1440], '4:5': [1440, 1800], '9:16': [1440, 2560] };
export const THEMES = [
  { id: 'steps', name: 'Basamak' },
  { id: 'glass', name: 'Cam kart' },
  { id: 'brand', name: 'Mağaza rengi' },
];
const FAM = '"Archivo Variable", "Archivo", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SAMPLE = 'ÇĞİÖŞÜçğıöşü AaBbGgQq 0123456789 %₺.,!';

// Eski tarayıcılar için roundRect yedeği
(function polyfill() {
  const impl = function (x, y, w, h, r = 0) {
    const a = Array.isArray(r) ? r : [r];
    const [tl, tr, br, bl] = a.length === 1 ? [a[0], a[0], a[0], a[0]] : a.length === 2 ? [a[0], a[1], a[0], a[1]] : a.length === 3 ? [a[0], a[1], a[2], a[1]] : a;
    const m = Math.min(w, h) / 2;
    const c = (v) => Math.max(0, Math.min(+v || 0, m));
    const [a1, a2, a3, a4] = [c(tl), c(tr), c(br), c(bl)];
    this.moveTo(x + a1, y);
    this.lineTo(x + w - a2, y); this.arcTo(x + w, y, x + w, y + a2, a2);
    this.lineTo(x + w, y + h - a3); this.arcTo(x + w, y + h, x + w - a3, y + h, a3);
    this.lineTo(x + a4, y + h); this.arcTo(x, y + h, x, y + h - a4, a4);
    this.lineTo(x, y + a1); this.arcTo(x, y, x + a1, y, a1);
    this.closePath();
  };
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = impl;
  if (typeof Path2D !== 'undefined' && !Path2D.prototype.roundRect) Path2D.prototype.roundRect = impl;
})();

export async function loadFonts() {
  if (!document.fonts?.load) return;
  await Promise.allSettled([500, 600, 700, 800, 900].map((w) => document.fonts.load(`${w} 64px "Archivo Variable"`, SAMPLE)));
}

function setFont(ctx, weight, size, stretch = 'normal') {
  ctx.font = `${weight} ${Math.max(1, Math.round(size))}px ${FAM}`;
  if ('fontStretch' in ctx) ctx.fontStretch = stretch;
}
function capH(ctx) {
  const m = ctx.measureText('H');
  return m.actualBoundingBoxAscent || parseFloat(ctx.font.match(/(\d+)px/)?.[1] || 40) * 0.72;
}
function measureSpaced(ctx, text, ls) {
  if (!('letterSpacing' in ctx)) return ctx.measureText(text).width;
  ctx.letterSpacing = `${ls}px`;
  const w = ctx.measureText(text).width;
  ctx.letterSpacing = '0px';
  return w;
}
function fillSpaced(ctx, text, x, y, ls) {
  if ('letterSpacing' in ctx) { ctx.letterSpacing = `${ls}px`; ctx.fillText(text, x, y); ctx.letterSpacing = '0px'; } else ctx.fillText(text, x, y);
}
function fitText(ctx, text, weight, maxSize, minSize, maxW, stretch = 'normal') {
  let size = maxSize;
  setFont(ctx, weight, size, stretch);
  let w = ctx.measureText(text).width;
  if (w > maxW) { size = Math.max(minSize, Math.floor((size * maxW) / w)); setFont(ctx, weight, size, stretch); w = ctx.measureText(text).width; }
  let t = text;
  while (w > maxW && t.length > 4) { t = `${t.slice(0, -2).trimEnd()}…`; w = ctx.measureText(t).width; }
  return { text: t, size, w };
}
function wrapLines(ctx, text, maxW, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const wd of words) {
    const test = cur ? `${cur} ${wd}` : wd;
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = wd; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    let last = `${keep[maxLines - 1]} ${lines.slice(maxLines).join(' ')}`;
    while (ctx.measureText(`${last}…`).width > maxW && last.length > 3) last = last.slice(0, -1);
    keep[maxLines - 1] = `${last.trimEnd()}…`;
    return keep;
  }
  return lines;
}
function hexRgb(hex) {
  let h = String(hex || '#000').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function shade(hex, amt) {
  const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
  const [r, g, b] = hexRgb(hex);
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}
export function autoInk(hex) {
  const [r, g, b] = hexRgb(hex).map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.42 ? '#111111' : '#FFFFFF';
}
function shadow(ctx, u, blur = 30, y = 10, a = 0.35) {
  ctx.shadowColor = `rgba(0,0,0,${a})`; ctx.shadowBlur = blur * u; ctx.shadowOffsetY = y * u; ctx.shadowOffsetX = 0;
}
function drawCover(ctx, img, x, y, w, h, fy = 0.5) {
  const iw = img.width, ih = img.height;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  const sx = (iw - sw) / 2;
  const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * fy));
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}
function drawContain(ctx, img, x, y, w, h) {
  const s = Math.min(w / img.width, h / img.height);
  const iw = img.width * s, ih = img.height * s;
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}
// Görselin kendisinden bulanık, koyulaştırılmış zemin: sığdırılan görselin kenarlarındaki boşluğu doldurur
function drawBackdrop(ctx, img, W, H, u) {
  if ('filter' in ctx) {
    const m = 80 * u;
    ctx.save();
    ctx.filter = `blur(${Math.round(44 * u)}px) saturate(1.2)`;
    drawCover(ctx, img, -m, -m, W + 2 * m, H + 2 * m, 0.5);
    ctx.restore();
    ctx.filter = 'none';
  } else {
    // filter desteklemeyen tarayıcılar: çok küçültüp büyütmek de yumuşak bir bulanıklık verir
    const c = document.createElement('canvas');
    c.width = 40; c.height = Math.max(1, Math.round((40 * H) / W));
    const cx = c.getContext('2d');
    cx.imageSmoothingQuality = 'high';
    drawCover(cx, img, 0, 0, c.width, c.height, 0.5);
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c, 0, 0, W, H); ctx.restore();
  }
  ctx.fillStyle = 'rgba(6,12,24,0.42)';
  ctx.fillRect(0, 0, W, H);
}
// Görselin tamamı, yazı bandının üstündeki alana sığar; kırpılmaz
function drawFitted(ctx, img, W, H, areaH, u) {
  drawBackdrop(ctx, img, W, H, u);
  const s = Math.min(W / img.width, areaH / img.height);
  const iw = img.width * s, ih = img.height * s;
  const x = (W - iw) / 2, y = Math.max(0, (areaH - ih) / 2);
  ctx.save(); shadow(ctx, u, 46, 14, 0.4);
  ctx.drawImage(img, x, y, iw, ih);
  ctx.restore();
  ctx.shadowColor = 'transparent';
  return { x, y, w: iw, h: ih };
}
export const TEXT_SCALE = { s: 0.72, m: 0.86, l: 1 };
function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function drawFallback(ctx, W, H, u, prod, bannerTop) {
  ctx.fillStyle = '#0A1424';
  ctx.fillRect(0, 0, W, H);
  glow(ctx, W * 0.16, H * 0.2, W * 0.78, 'rgba(124, 58, 237, 0.55)');
  glow(ctx, W * 0.9, H * 0.08, W * 0.62, 'rgba(236, 72, 153, 0.36)');
  glow(ctx, W * 0.66, H * 0.66, W * 0.72, 'rgba(14, 165, 233, 0.26)');
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = Math.max(1, 2 * u);
  const step = 96 * u;
  ctx.beginPath();
  for (let x = step / 2; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = step / 2; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  ctx.restore();
  if (!prod) return;
  const top = 280 * u, bottom = Math.max(top + 320 * u, bannerTop - 70 * u);
  const pad = 40 * u;
  const boxW = W * 0.66 - pad * 2, boxH = bottom - top - pad * 2;
  const s = Math.min(boxW / prod.width, boxH / prod.height);
  const iw = prod.width * s, ih = prod.height * s;
  const cx = W / 2, cy = top + (bottom - top) / 2;
  ctx.save();
  shadow(ctx, u, 70, 24, 0.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(cx - iw / 2 - pad, cy - ih / 2 - pad, iw + pad * 2, ih + pad * 2, 40 * u); ctx.fill();
  ctx.restore();
  ctx.drawImage(prod, cx - iw / 2, cy - ih / 2, iw, ih);
}

function layoutPrice(ctx, W, u, padL, padR, priceStr, pill, boxPad) {
  const avail = W - padL - padR;
  const measure = (s) => {
    let pw = 0, tw = 0;
    if (priceStr) {
      setFont(ctx, 900, s); pw = measureSpaced(ctx, priceStr, -0.02 * s);
      setFont(ctx, 800, s * 0.6); tw = ctx.measureText('TL').width;
    }
    const gapTL = priceStr ? s * 0.07 : 0;
    let pillObj = null;
    if (pill) {
      let pf = Math.max(38 * u, s * 0.26);
      setFont(ctx, 750, pf);
      let ptw = ctx.measureText(pill).width;
      if (ptw + 60 * u > avail) { pf = Math.max(24 * u, (pf * (avail - 60 * u)) / ptw); setFont(ctx, 750, pf); ptw = ctx.measureText(pill).width; }
      pillObj = { w: ptw + 60 * u, h: pf * 1.85, f: pf, tw: ptw };
    }
    return { s, pw, tw, gapTL, lineW: pw + gapTL + tw + boxPad * 2, pill: pillObj };
  };
  if (!priceStr) return { ...measure(160 * u), pillRow: true };
  for (let s = 196 * u; s >= 128 * u; s -= 6 * u) {
    const m = measure(s);
    if (padL + m.lineW + (m.pill ? 36 * u + m.pill.w : 0) + padR <= W) return { ...m, pillRow: false };
  }
  for (let s = 196 * u; s >= 80 * u; s -= 6 * u) {
    const m = measure(s);
    if (padL + m.lineW + padR <= W) return { ...m, pillRow: !!m.pill };
  }
  return { ...measure(80 * u), pillRow: !!pill };
}

// Kanal logosu fiyat satırının sağ ucunda durur: fiyat ve yanındaki etiket ona değmesin diye sağda yer ayrılır
export const CHANNEL_D = 190;
function layout(ctx, W, H, u, post, theme, logoD = 0) {
  const inset = theme === 'glass' ? 40 * u : 0;
  const padL = inset + (theme === 'glass' ? 64 * u : 64 * u);
  const padR = inset + 56 * u;
  const padRPrice = padR + (logoD ? logoD + 34 * u : 0);
  const titleMax = W - padL - padR - (theme === 'steps' ? 110 * u : 0);
  const rows = [];
  const t1 = str(post.t1), t2 = str(post.t2);
  if (t1) { const f = fitText(ctx, t1, 800, 100 * u, 52 * u, titleMax); rows.push({ k: 't1', ...f, h: f.size * 1.34 }); }
  if (t2) { const f = fitText(ctx, t2, 600, 78 * u, 42 * u, titleMax); rows.push({ k: 't2', ...f, h: f.size * 1.36 }); }
  const priceStr = post.price ? fmtPrice(post.price) : '';
  const deal = dealRow(ctx, u, post, priceStr, W - padL - padR);
  if (deal) rows.push(deal);
  const pill = pillText(post);
  const boxPad = theme === 'brand' ? 30 * u : 0;
  const P = priceStr || pill ? layoutPrice(ctx, W, u, padL, padRPrice, priceStr, pill, boxPad) : null;
  if (P?.pillRow && P.pill) rows.push({ k: 'pill', h: P.pill.h + 28 * u, w: P.pill.w });
  if (!rows.length && !priceStr) return null;
  const priceH = priceStr ? P.s * 1.02 + boxPad * 2 + (theme === 'brand' ? 40 : 28) * u : 0;
  const topPad = theme === 'steps' ? 18 * u : theme === 'brand' ? 58 * u : 46 * u;
  const bottomGap = theme === 'glass' ? 40 * u : 0;
  const extra = (priceStr ? 0 : 30 * u) + (theme === 'glass' ? 22 * u : 0);
  const inner = topPad + rows.reduce((a, r) => a + r.h, 0) + priceH + extra;
  const top = H - bottomGap - inner;
  let y = top + topPad;
  for (const r of rows) { r.y = y; y += r.h; }
  return { theme, inset, padL, padR, rows, P, priceStr, pill, priceY: y, priceH, top, bottom: H - bottomGap, boxPad, logoD };
}

// Eski fiyat (eğik çizgiyle) ve "Piyasanın ~X TL Altında" etiketi: fiyatın hemen üstünde kendi satırı
const DEAL_BG = '#2BD576', DEAL_INK = '#04291A';
function dealRow(ctx, u, post, priceStr, avail) {
  const oldStr = post.oldOnImg && priceStr && post.old > post.price ? `${fmtPrice(post.old)} TL` : '';
  const cmp = post.marketOnImg !== false ? compareLine(post)?.t || '' : '';
  if (!oldStr && !cmp) return null;
  for (let k = 1; k >= 0.6; k -= 0.05) {
    const of = 66 * u * k, pf = 46 * u * k, gap = 30 * u * k;
    setFont(ctx, 700, of); const ow = oldStr ? ctx.measureText(oldStr).width : 0;
    setFont(ctx, 800, pf); const tw = cmp ? ctx.measureText(cmp).width : 0;
    const pw = cmp ? tw + 52 * u * k : 0, ph = pf * 1.8;
    const w = ow + (ow && pw ? gap : 0) + pw;
    if (w <= avail || k <= 0.61) return { k: 'deal', oldStr, cmp, of, pf, ow, pw, ph, gap, w, h: Math.max(of * 1.25, ph) + 22 * u };
  }
  return null;
}
function drawDeal(ctx, u, r, x, oldColor) {
  const mid = r.y + (r.h - 22 * u) / 2 + 11 * u;
  let cx = x;
  if (r.oldStr) {
    setFont(ctx, 700, r.of);
    const ch = capH(ctx), base = mid + ch / 2;
    ctx.fillStyle = oldColor;
    ctx.fillText(r.oldStr, cx, base);
    // Eğik ince çizgi: rakamları ortadan kapatmaz, eski fiyat okunur kalır
    ctx.save();
    ctx.strokeStyle = '#FF4B3E'; ctx.lineWidth = Math.max(2, r.of * 0.05); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 4 * u, base + ch * 0.04); ctx.lineTo(cx + r.ow + 4 * u, base - ch * 1.0); ctx.stroke();
    ctx.restore();
    cx += r.ow + (r.pw ? r.gap : 0);
  }
  if (r.cmp) {
    ctx.save(); shadow(ctx, u, 14, 4, 0.25);
    ctx.fillStyle = DEAL_BG;
    ctx.beginPath(); ctx.roundRect(cx, mid - r.ph / 2, r.pw, r.ph, r.ph / 2); ctx.fill(); ctx.restore();
    setFont(ctx, 800, r.pf);
    ctx.fillStyle = DEAL_INK;
    ctx.fillText(r.cmp, cx + (r.pw - ctx.measureText(r.cmp).width) / 2, mid + capH(ctx) / 2);
  }
}

function drawPill(ctx, x, y, P, text, bg, ink) {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(x, y, P.w, P.h, P.h * 0.3); ctx.fill();
  setFont(ctx, 750, P.f);
  ctx.fillStyle = ink;
  const ch = capH(ctx);
  ctx.fillText(text, x + (P.w - P.tw) / 2, y + P.h / 2 + ch / 2);
  ctx.restore();
}

function drawRowsText(S, c1, c2, pillBg, pillInk, oldColor = c2) {
  const { ctx, lay, u } = S;
  for (const r of lay.rows) {
    if (r.k === 'deal') { drawDeal(ctx, u, r, lay.padL, oldColor); continue; }
    if (r.k === 't1' || r.k === 't2') {
      setFont(ctx, r.k === 't1' ? 800 : 600, r.size);
      ctx.fillStyle = r.k === 't1' ? c1 : c2;
      const ch = capH(ctx);
      ctx.fillText(r.text, lay.padL, r.y + r.h / 2 + ch / 2);
    } else if (r.k === 'pill') {
      drawPill(ctx, lay.padL, r.y + (r.h - lay.P.pill.h) / 2, lay.P.pill, lay.pill, pillBg, pillInk);
    }
  }
}

function drawPriceRow(S, { text, pillBg, pillInk, oldColor }) {
  const { ctx, u, lay, post, W } = S;
  if (!lay.priceStr) return;
  const P = lay.P, bp = lay.boxPad, x0 = lay.padL;
  const base = lay.priceY + bp + P.s * 0.86;
  ctx.fillStyle = text;
  setFont(ctx, 900, P.s);
  fillSpaced(ctx, lay.priceStr, x0 + bp, base, -0.02 * P.s);
  const ch = capH(ctx);
  setFont(ctx, 800, P.s * 0.6);
  ctx.fillText('TL', x0 + bp + P.pw + P.gapTL, base);
  if (P.pill && !P.pillRow) {
    drawPill(ctx, x0 + P.lineW + 36 * u, base - ch * 0.42 - P.pill.h / 2, P.pill, lay.pill, pillBg, pillInk);
  }

}

function drawSteps(S) {
  const { ctx, W, H, u, lay, settings } = S;
  const navy = settings.bannerColor || '#0E1A29';
  const path = new Path2D();
  const r = 30 * u;
  lay.rows.forEach((row, i) => {
    const w = Math.min(W, lay.padL + row.w + lay.padR);
    const y0 = i === 0 ? lay.top : row.y;
    path.roundRect(0, y0, w, H - y0 + 2, [0, r, 0, 0]);
  });
  if (lay.priceStr) {
    const y0 = lay.rows.length ? lay.priceY : lay.top;
    path.roundRect(0, y0, W, H - y0 + 2, lay.rows.length ? 0 : [0, r, 0, 0]);
  }
  const g = ctx.createLinearGradient(0, lay.top, 0, H);
  g.addColorStop(0, shade(navy, 0.05)); g.addColorStop(1, shade(navy, -0.3));
  ctx.save(); shadow(ctx, u, 50, -6, 0.38); ctx.fillStyle = g; ctx.fill(path); ctx.restore();
  const ink = shade(navy, -0.4);
  drawRowsText(S, '#FFFFFF', '#DCE6F3', '#FFFFFF', ink, '#E8EEF7');
  drawPriceRow(S, { text: '#FFFFFF', pillBg: '#FFFFFF', pillInk: ink, oldColor: 'rgba(220,230,243,0.78)' });
}

function drawGlass(S) {
  const { ctx, W, u, lay, bg, store } = S;
  const x = lay.inset, y = lay.top, w = W - 2 * lay.inset, h = lay.bottom - lay.top, r = 44 * u;
  ctx.save(); shadow(ctx, u, 60, 18, 0.45); ctx.fillStyle = 'rgba(8,14,26,0.4)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
  if (bg && 'filter' in ctx) {
    ctx.filter = `blur(${Math.round(30 * u)}px) saturate(1.25)`;
    drawCover(ctx, bg, 0, 0, W, S.H, 0.4);
    ctx.filter = 'none';
  }
  ctx.fillStyle = 'rgba(9,16,30,0.64)';
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = store?.color || '#FFC629';
  ctx.beginPath(); ctx.roundRect(x + 24 * u, y + 46 * u, 10 * u, h - 92 * u, 5 * u); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2.5 * u;
  ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h - 2, r); ctx.stroke(); ctx.restore();
  drawRowsText(S, '#FFFFFF', '#E2EAF5', '#FFFFFF', '#0B1422', '#EDF2F9');
  drawPriceRow(S, { text: '#FFFFFF', pillBg: '#FFFFFF', pillInk: '#0B1422', oldColor: 'rgba(226,234,245,0.78)' });
}

function drawBrand(S) {
  const { ctx, W, H, u, lay, store, settings } = S;
  const color = store?.color || settings.bannerColor || '#0E1A29';
  const ink = store ? (store.ink || autoInk(color)) : '#FFFFFF';
  const light = ink.toUpperCase() === '#FFFFFF';
  const slant = 36 * u;
  ctx.save(); shadow(ctx, u, 50, -8, 0.35);
  const g = ctx.createLinearGradient(0, lay.top, W, H);
  g.addColorStop(0, shade(color, 0.08)); g.addColorStop(1, shade(color, -0.2));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, lay.top + slant * 0.3); ctx.lineTo(W, lay.top - slant); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.restore();
  const ink2 = light ? 'rgba(255,255,255,0.88)' : 'rgba(17,17,17,0.8)';
  drawRowsText(S, ink, ink2, '#111827', '#FFFFFF');
  if (lay.priceStr) {
    const P = lay.P;
    ctx.save(); shadow(ctx, u, 24, 8, 0.25); ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.roundRect(lay.padL, lay.priceY, P.lineW, P.s * 1.02 + lay.boxPad * 2, 26 * u); ctx.fill(); ctx.restore();
  }
  drawPriceRow(S, { text: '#0B1422', pillBg: '#111827', pillInk: '#FFFFFF', oldColor: ink2 });
}

function drawMobileStrip(S) {
  const { ctx, u, store, lay } = S;
  const text = `${store.name} Mobil Uygulamaya Özel`;
  setFont(ctx, 800, 42 * u);
  const tw = ctx.measureText(text).width;
  const ch = capH(ctx);
  const h = 80 * u, iw = 26 * u, ih = 44 * u;
  const w = 30 * u + iw + 18 * u + tw + 34 * u;
  const x = lay.theme === 'glass' ? lay.inset + 24 * u : 58 * u;
  const y = lay.top - h - (lay.theme === 'brand' ? 56 * u : 22 * u);
  const color = store.color || '#FF6000';
  const ink = store.ink || autoInk(color);
  ctx.save(); shadow(ctx, u, 24, 8, 0.3); ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 4 * u;
  ctx.beginPath(); ctx.roundRect(x + 30 * u, y + (h - ih) / 2, iw, ih, 6 * u); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 30 * u + iw / 2, y + (h + ih) / 2 - 7 * u, 2.6 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  setFont(ctx, 800, 42 * u);
  ctx.fillStyle = ink;
  ctx.fillText(text, x + 30 * u + iw + 18 * u, y + h / 2 + ch / 2);
}

function drawBadges(S) {
  const { ctx, W, u, store, logos, post } = S;
  if (!store || post.badges === false) return 0;
  const color = store.color || '#FF9900';
  const ink = store.ink || autoInk(color);
  const x = 58 * u, h = 226 * u;
  let w = 206 * u, f = null;
  if (!logos.square) { f = fitText(ctx, store.name, 850, 62 * u, 30 * u, 420 * u); w = Math.max(w, f.w + 70 * u); }
  ctx.save(); shadow(ctx, u, 30, 10, 0.35); ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, -40 * u, w, h + 40 * u, 38 * u); ctx.fill(); ctx.restore();
  if (logos.square) drawContain(ctx, logos.square, x + 26 * u, 26 * u, w - 52 * u, h - 52 * u);
  else {
    setFont(ctx, 850, f.size);
    ctx.fillStyle = ink;
    const ch = capH(ctx);
    ctx.fillText(f.text, x + (w - f.w) / 2, h * 0.54 + ch / 2);
  }
  const ph = 112 * u, acc = 14 * u, pad = 34 * u, top = 58 * u;
  let pw = 0, draw = null;
  if (logos.wide) {
    const lh = 66 * u;
    const lw = Math.min(460 * u, (lh * logos.wide.width) / logos.wide.height);
    pw = acc + pad * 2 + lw;
    draw = (px) => drawContain(ctx, logos.wide, px + acc + pad, top + (ph - lh) / 2, lw, lh);
  } else if (store.domain) {
    const df = fitText(ctx, store.domain, 620, 58 * u, 34 * u, 560 * u);
    pw = acc + pad * 2 + df.w;
    draw = (px) => { setFont(ctx, 620, df.size); ctx.fillStyle = '#FFFFFF'; const ch = capH(ctx); ctx.fillText(df.text, px + acc + pad, top + ph / 2 + ch / 2); };
  }
  if (draw) {
    const px = W - 44 * u - pw;
    ctx.save(); shadow(ctx, u, 26, 8, 0.35); ctx.fillStyle = 'rgba(17,24,36,0.9)';
    ctx.beginPath(); ctx.roundRect(px, top, pw, ph, 22 * u); ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.roundRect(px, top, pw, ph, 22 * u); ctx.clip();
    ctx.fillStyle = color; ctx.fillRect(px, top, acc, ph); ctx.restore();
    draw(px);
  }
  return h;
}

function drawStickers(S, tagBottom) {
  const { ctx, W, u, post } = S;
  let y = (tagBottom || 20 * u) + 34 * u;
  const x = 58 * u;
  const callout = str(post.callout);
  if (callout) {
    setFont(ctx, 800, 50 * u);
    const lines = wrapLines(ctx, callout, W * 0.62 - 56 * u, 2);
    const lw = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const lh = 50 * u * 1.24;
    const bw = lw + 56 * u, bh = lines.length * lh + 34 * u;
    ctx.save(); shadow(ctx, u, 24, 8, 0.3); ctx.fillStyle = '#FFC629';
    ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 20 * u); ctx.fill(); ctx.restore();
    setFont(ctx, 800, 50 * u);
    ctx.fillStyle = '#1A1405';
    const ch = capH(ctx);
    lines.forEach((l, i) => ctx.fillText(l, x + 28 * u, y + 17 * u + lh * i + lh / 2 + ch / 2));
    y += bh + 26 * u;
  }
  const stock = str(post.stock);
  if (stock) {
    const f = fitText(ctx, trUpper(stock), 900, 86 * u, 44 * u, W * 0.6, 'semi-expanded');
    const bw = f.w + 64 * u, bh = f.size * 1.42;
    ctx.save();
    ctx.translate(x + bw / 2, y + bh / 2);
    ctx.rotate((-3 * Math.PI) / 180);
    shadow(ctx, u, 26, 10, 0.35);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 22 * u); ctx.fill();
    ctx.shadowColor = 'transparent';
    setFont(ctx, 900, f.size, 'semi-expanded');
    ctx.fillStyle = '#E3262F';
    const ch = capH(ctx);
    ctx.fillText(f.text, -f.w / 2, ch / 2);
    ctx.restore();
  }
}

// Kanal logosu: yuvarlak logolar daire içinde, yatay logolar koyu yuvarlak köşeli kutuda; ince açık kenar ve gölge
function drawChannelLogo(ctx, img, cx, cy, D, u) {
  const r = img.width / img.height;
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (r > 0.88 && r < 1.14) {
    ctx.save(); shadow(ctx, u, 28, 10, 0.5); ctx.fillStyle = '#0B1422';
    ctx.beginPath(); ctx.arc(cx, cy, D / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, D / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(img, cx - D / 2, cy - D / 2, D, D); ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.arc(cx, cy, D / 2 + 1.5 * u, 0, Math.PI * 2); ctx.stroke();
  } else {
    const h = D * 0.72, w = Math.min(D * 2.4, h * r + 36 * u), x = cx + D / 2 - w, y = cy - h / 2;
    ctx.save(); shadow(ctx, u, 26, 8, 0.45); ctx.fillStyle = 'rgba(11,20,34,0.92)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 22 * u); ctx.fill(); ctx.restore();
    drawContain(ctx, img, x + 18 * u, y + 14 * u, w - 36 * u, h - 28 * u);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5 * u;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 22 * u); ctx.stroke();
  }
  ctx.restore();
}
function placeChannelLogo(S) {
  const { ctx, W, H, u, lay, logos, post } = S;
  const img = logos.channel;
  if (!img || post.channelMark === false) return;
  const D = CHANNEL_D * u;
  if (!lay) { drawChannelLogo(ctx, img, W - 48 * u - D / 2, H - 48 * u - D / 2, D, u); return; }
  const cx = W - lay.padR - D / 2;
  if (lay.priceStr) {
    // Fiyat satırının ortasına hizalı
    const cy = lay.priceY + (lay.P.s * 1.02 + lay.boxPad * 2) / 2;
    drawChannelLogo(ctx, img, cx, Math.min(cy, lay.bottom - 18 * u - D / 2), D, u);
  } else {
    drawChannelLogo(ctx, img, cx, lay.bottom - 26 * u - D / 2, D, u);
  }
}

function drawDiscount(S, pct) {
  const { ctx, W, u } = S;
  const r = 108 * u, cx = W - 70 * u - r, cy = 210 * u + r;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-10 * Math.PI) / 180);
  shadow(ctx, u, 30, 10, 0.4);
  ctx.fillStyle = '#FF3B30';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 5 * u;
  ctx.beginPath(); ctx.arc(0, 0, r - 14 * u, 0, Math.PI * 2); ctx.stroke();
  const f = fitText(ctx, `%${pct}`, 900, 92 * u, 50 * u, r * 1.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(f.text, -f.w / 2, 14 * u);
  setFont(ctx, 800, 28 * u);
  const w2 = ctx.measureText('İNDİRİM').width;
  ctx.fillText('İNDİRİM', -w2 / 2, 58 * u);
  ctx.restore();
}

export class Composer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render({ bg = null, prod = null, post, store = null, logos = {}, settings }) {
    const [W, H] = SIZES[post.aspect] || SIZES['1:1'];
    if (this.cv.width !== W) this.cv.width = W;
    if (this.cv.height !== H) this.cv.height = H;
    const ctx = this.ctx;
    const u = W / 1600;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'transparent';
    const full = post.mode === 'full' && !!bg;
    const theme = THEMES.some((t) => t.id === post.theme) ? post.theme : 'steps';
    // Yazı boyutu: bant, rozetler ve etiketler birlikte küçülür; konumlar kenarlara bağlı kalır
    const uo = u * (TEXT_SCALE[settings?.textSize] || TEXT_SCALE.m);
    const logoD = logos.channel && post.channelMark !== false ? CHANNEL_D * uo : 0;
    const lay = full ? null : layout(ctx, W, H, uo, post, theme, logoD);
    const fit = settings?.bgFit !== 'fill';
    if (bg && fit) {
      // Yazı bandının üstüne sığdır; bandın biraz altına girebilir. Gemini yazdıysa tüm çerçeve.
      const areaH = lay ? Math.min(H, lay.top + 0.035 * H) : H;
      drawFitted(ctx, bg, W, H, areaH, u);
    } else if (bg) drawCover(ctx, bg, 0, 0, W, H, 0.4);
    else drawFallback(ctx, W, H, u, prod, lay ? lay.top : H);
    const S = { ctx, W, H, u: uo, post, store, logos, settings, bg, lay };
    // Gemini her şeyi yazdıysa yalnızca kanal logosu eklenir (istemde sağ alt köşe boş bırakılır)
    if (full) { placeChannelLogo(S); return null; }
    if (lay) {
      if (theme === 'glass') drawGlass(S);
      else if (theme === 'brand') drawBrand(S);
      else drawSteps(S);
      if (post.mobileOnly && post.mobileStrip !== false && store) drawMobileStrip(S);
    }
    placeChannelLogo(S);
    const tagH = drawBadges(S);
    drawStickers(S, tagH);
    if (post.discBadge) { const pct = discount(post.price, post.old); if (pct) drawDiscount(S, pct); }
    return lay;
  }

  toBlob(type = 'image/jpeg', quality = 0.92) {
    return new Promise((res, rej) => this.cv.toBlob((b) => (b ? res(b) : rej(new Error('Görsel dışa aktarılamadı'))), type, quality));
  }
}
