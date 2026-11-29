// Fırsat Stüdyosu → WhatsApp Web
// Uygulamadan gelen gönderinin görselini ve metnini açık sohbete yerleştirir.
// Asla kendiliğinden göndermez: son kontrol ve Gönder kullanıcıda.
(() => {
  if (window.__firsatWA) return;
  window.__firsatWA = true;

  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const harf = (s) => String(s || '').replace(/[^\p{L}\p{N}]/gu, '').toLocaleLowerCase('tr');
  const ESKI = 30 * 60 * 1000; // yarım saatten eski gönderi yerleştirilmez

  let yuk = null;       // { id, text, b64, mime, ad, at }
  let dosya = null;
  let durum = 'yok';    // yok | bekliyor | sohbet | yerlesiyor | yerlesti | hata
  let mesaj = '';
  let hedef = '';       // son yerleştirilen sohbetin adı: o sohbet açıkken kendiliğinden yerleşir
  let onizleme = null;  // açıklama kutusu
  let kapanis = 0;
  const otoDenendi = new Set();

  try { chrome.storage.local.get('waHedef').then((r) => { hedef = (r && r.waHedef) || ''; }).catch(() => {}); } catch (e) { /* depolama yok */ }

  // ---------- Panel
  let host = null, kok = null;
  const benim = (el) => !!host && !!el && (el === host || host.contains(el));
  function panel() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = 'firsat-wa';
    host.style.cssText = 'position:fixed;top:72px;right:20px;z-index:2147483647;';
    kok = host.attachShadow({ mode: 'open' });
    kok.innerHTML = `<style>
      :host { all: initial; }
      .kart { box-sizing: border-box; width: 336px; display: grid; grid-template-columns: 64px 1fr; gap: 12px; padding: 14px;
        font: 14px/1.4 "Segoe UI", system-ui, sans-serif; color: #111b21; background: #fff; border-radius: 12px;
        border: 1px solid #d1d7db; box-shadow: 0 6px 24px rgba(11,20,26,.18); }
      img { width: 64px; height: 64px; object-fit: cover; border-radius: 8px; background: #f0f2f5; }
      b { display: block; font-size: 13px; color: #667781; font-weight: 600; margin-bottom: 2px; }
      p { margin: 0 0 10px; }
      .dugmeler { display: flex; gap: 8px; flex-wrap: wrap; }
      button { font: inherit; font-weight: 600; border-radius: 18px; padding: 6px 14px; cursor: pointer; border: 1px solid #d1d7db; background: #fff; color: #111b21; }
      button.ana { background: #008069; border-color: #008069; color: #fff; }
      button:disabled { opacity: .55; cursor: default; }
      button:focus-visible { outline: 2px solid #008069; outline-offset: 2px; }
      @media (prefers-color-scheme: dark) {
        .kart { background: #233138; color: #e9edef; border-color: #3b4a54; }
        b { color: #8696a0; } button { background: #233138; color: #e9edef; border-color: #3b4a54; }
        button.ana { background: #00a884; border-color: #00a884; color: #111b21; }
      }
    </style>
    <div class="kart" role="dialog" aria-label="Fırsat Stüdyosu">
      <img alt="Gönderilecek görsel">
      <div><b>Fırsat Stüdyosu</b><p role="status"></p>
        <div class="dugmeler"><button class="ana" type="button"></button><button class="kapat" type="button">Kapat</button></div>
      </div>
    </div>`;
    kok.querySelector('img').addEventListener('error', (e) => { e.target.style.visibility = 'hidden'; });
    kok.querySelector('.ana').addEventListener('click', () => { yerlestir(true); });
    kok.querySelector('.kapat').addEventListener('click', () => kapat(true));
    document.documentElement.append(host);
  }
  function ciz() {
    if (!yuk) return;
    panel();
    const img = kok.querySelector('img');
    const src = `data:${yuk.mime};base64,${yuk.b64}`;
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    kok.querySelector('p').textContent = mesaj;
    const ana = kok.querySelector('.ana');
    const etiket = { sohbet: 'Buraya yerleştir', hata: 'Tekrar dene' }[durum] || '';
    ana.hidden = !etiket;
    ana.textContent = etiket;
    ana.disabled = durum === 'yerlesiyor';
  }
  function kapat(elle) {
    if (yuk) chrome.runtime.sendMessage({ type: 'wa-bitti', id: yuk.id }).catch(() => {});
    yuk = null; dosya = null; durum = 'yok'; onizleme = null; kapanis = 0;
    if (host) host.remove();
    host = null; kok = null;
    if (elle) { /* kullanıcı kapattı */ }
  }

  // ---------- WhatsApp sayfasını tanıma
  function gorunur(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.display !== 'none';
  }
  const yanda = (el) => !!el.closest('#side, #pane-side');
  const kutular = () => [...document.querySelectorAll('[contenteditable="true"]')].filter((el) => !yanda(el) && gorunur(el));
  function yaziKutusu() {
    const sorgular = ['#main footer div[contenteditable="true"]', 'footer div[role="textbox"][contenteditable="true"]', '#main div[role="textbox"][contenteditable="true"]'];
    for (const q of sorgular) for (const el of document.querySelectorAll(q)) if (gorunur(el) && !yanda(el)) return el;
    return null;
  }
  function sohbetAdi() {
    const h = document.querySelector('#main header');
    if (!h) return '';
    const s = h.querySelector('span[dir="auto"][title]') || h.querySelector('[title]:not(img)') || h.querySelector('span[dir="auto"]');
    return String((s && (s.getAttribute('title') || s.textContent)) || '').trim().slice(0, 80);
  }
  // Eleman başka bir katmanın (görsel önizlemesi) altında mı kaldı?
  function ortulu(el) {
    const r = el.getBoundingClientRect();
    const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!e && !el.contains(e) && !e.contains(el) && !benim(e);
  }
  const GONDER = '[data-icon="send"], [data-icon="wds-ic-send-filled"], [data-icon="send-light"], [aria-label="Gönder"], [aria-label="Send"]';
  const gonderDugmeleri = () => [...document.querySelectorAll(GONDER)].filter((el) => gorunur(el) && !el.closest('footer'));
  function anlik(kutu) {
    return {
      kutular: new Set(kutular()),
      resimler: new Set(document.querySelectorAll('img[src^="blob:"]')),
      gonder: new Set(gonderDugmeleri()),
      ortulu: ortulu(kutu),
    };
  }
  function aciklamaBul(kutu, once) {
    const ae = document.activeElement && document.activeElement.closest && document.activeElement.closest('[contenteditable="true"]');
    if (ae && ae !== kutu && !yanda(ae) && !benim(ae)) return ae;
    const yeni = kutular().filter((el) => el !== kutu && !once.kutular.has(el));
    return yeni.length ? yeni[yeni.length - 1] : null;
  }
  async function onizlemeBekle(kutu, once, sure) {
    const bitis = Date.now() + sure;
    while (Date.now() < bitis) {
      await bekle(150);
      const yeniKutu = kutular().some((el) => el !== kutu && !once.kutular.has(el));
      const yeniResim = [...document.querySelectorAll('img[src^="blob:"]')].some((i) => !once.resimler.has(i) && gorunur(i));
      const yeniGonder = gonderDugmeleri().some((el) => !once.gonder.has(el));
      const gitti = !gorunur(kutu) || (!once.ortulu && ortulu(kutu));
      if (yeniKutu || yeniResim || yeniGonder || gitti) {
        // Açıklama kutusu bazen bir an sonra gelir
        for (let i = 0; i < 10; i++) {
          const k = aciklamaBul(kutu, once);
          if (k) return { kutu: k };
          await bekle(150);
        }
        return { kutu: null };
      }
    }
    return null;
  }

  // ---------- Yerleştirme
  async function dosyaGirisi() {
    const bul = () => [...document.querySelectorAll('input[type="file"]')].find((i) => /image|\*/.test(i.accept || '*') && !yanda(i));
    let i = bul();
    if (i) return i;
    const ikon = document.querySelector(['plus-rounded', 'plus', 'attach-menu-plus', 'clip', 'wds-ic-plus'].map((n) => `#main footer [data-icon="${n}"]`).join(', ')
      + ', #main footer [aria-label="Ekle"], #main footer [aria-label="Attach"], #main footer [title="Ekle"], #main footer [title="Attach"]');
    const dugme = ikon && (ikon.closest('button, [role="button"]') || ikon);
    if (!dugme) return null;
    dugme.click();
    for (let k = 0; k < 12 && !i; k++) { await bekle(150); i = bul(); }
    if (!i) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    return i || null;
  }
  async function gorselKoy(kutu) {
    const once = anlik(kutu);
    const aktarim = () => { const d = new DataTransfer(); d.items.add(dosya); return d; };
    // 1) Ctrl+V gibi yapıştır
    kutu.focus();
    kutu.dispatchEvent(new ClipboardEvent('paste', { clipboardData: aktarim(), bubbles: true, cancelable: true, composed: true }));
    let s = await onizlemeBekle(kutu, once, 5000);
    if (s) return s;
    // 2) Sohbete sürükle-bırak
    const alan = kutu.closest('#main') || document.querySelector('#main') || kutu;
    const d = aktarim();
    for (const t of ['dragenter', 'dragover', 'drop']) alan.dispatchEvent(new DragEvent(t, { dataTransfer: d, bubbles: true, cancelable: true, composed: true }));
    s = await onizlemeBekle(kutu, once, 5000);
    if (s) return s;
    // 3) Ek (+) düğmesindeki dosya seçici
    const giris = await dosyaGirisi();
    if (giris) {
      giris.files = aktarim().files;
      giris.dispatchEvent(new Event('change', { bubbles: true }));
      s = await onizlemeBekle(kutu, once, 6000);
      if (s) return s;
    }
    return null;
  }
  function sonaGit(kutu) {
    try {
      const r = document.createRange();
      r.selectNodeContents(kutu);
      r.collapse(false);
      const sec = getSelection();
      sec.removeAllRanges();
      sec.addRange(r);
    } catch (e) { /* seçim yok */ }
  }
  function yazili(kutu, metin) {
    const ic = harf(kutu.innerText || kutu.textContent);
    const tum = harf(metin);
    if (!tum) return true;
    return ic.includes(tum.slice(0, 8)) && ic.length >= Math.min(tum.length, 30) * 0.6;
  }
  async function metinYaz(kutu, metin) {
    kutu.focus();
    sonaGit(kutu);
    const d = new DataTransfer();
    d.setData('text/plain', metin);
    kutu.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true, composed: true }));
    await bekle(300);
    if (yazili(kutu, metin)) return true;
    if (harf(kutu.textContent).length) return false; // yarım yazıldıysa ikinci kez yazma
    kutu.focus();
    sonaGit(kutu);
    metin.split('\n').forEach((satir, i) => {
      if (i) document.execCommand('insertLineBreak');
      if (satir) document.execCommand('insertText', false, satir);
    });
    await bekle(300);
    return yazili(kutu, metin);
  }
  async function panoya(metin) {
    try { await navigator.clipboard.writeText(metin); return true; } catch (e) { return false; }
  }

  async function yerlestir(elle) {
    if (!yuk || !dosya || durum === 'yerlesiyor' || durum === 'yerlesti') return;
    if (Date.now() - (yuk.at || 0) > ESKI && !elle) return;
    const kutu = yaziKutusu();
    if (!kutu) { tick(); return; }
    const ad = sohbetAdi();
    durum = 'yerlesiyor';
    mesaj = `${ad ? `"${ad}"` : 'Açık sohbet'} için görsel ve metin yerleştiriliyor…`;
    ciz();
    try {
      const s = await gorselKoy(kutu);
      if (!yuk) return; // bu arada kapatıldı
      if (!s) {
        durum = 'hata';
        mesaj = "Görsel yerleştirilemedi. WhatsApp sayfası değişmiş olabilir: Tekrar dene'ye bas ya da uygulamadaki Görseli kopyala ile Ctrl+V kullan.";
        ciz();
        return;
      }
      const metinTamam = !yuk.text || (s.kutu ? await metinYaz(s.kutu, yuk.text) : false);
      if (!yuk) return;
      onizleme = s.kutu;
      if (ad) { hedef = ad; chrome.storage.local.set({ waHedef: ad }).catch(() => {}); }
      chrome.runtime.sendMessage({ type: 'wa-bitti', id: yuk.id }).catch(() => {});
      durum = 'yerlesti';
      if (metinTamam) {
        mesaj = "Görsel ve metin yerleşti. Kontrol et, sonra Gönder'e bas.";
      } else {
        await panoya(yuk.text);
        mesaj = 'Görsel yerleşti, metin yerleşmedi. Metin panoda: açıklama kutusuna tıklayıp Ctrl+V ile yapıştır, sonra gönder.';
      }
      ciz();
      if (onizleme) { onizleme.focus(); sonaGit(onizleme); }
    } catch (e) {
      durum = 'hata';
      mesaj = `Yerleştirilemedi: ${(e && e.message) || e}`;
      ciz();
    }
  }

  // ---------- Durum takibi
  function tick() {
    if (!yuk || durum === 'yerlesiyor') return;
    if (durum === 'yerlesti') {
      // Önizleme kapandı (gönderildi ya da vazgeçildi): paneli kaldır
      const kapandi = onizleme ? !gorunur(onizleme) : Date.now() - (yuk.at || 0) > 120000;
      if (kapandi) { kapanis = kapanis || Date.now(); if (Date.now() - kapanis > 1500) kapat(false); }
      return;
    }
    const kutu = yaziKutusu();
    const ad = sohbetAdi();
    if (!kutu) {
      durum = 'bekliyor';
      const girisYok = !document.querySelector('#side, #pane-side');
      mesaj = girisYok
        ? 'WhatsApp Web açılıyor. Giriş yaptıktan sonra sohbeti ya da kanalı aç.'
        : hedef ? `"${hedef}" sohbetini aç; açınca görsel ve metin kendiliğinden yerleşir.` : "Gönderilecek sohbeti ya da kanalı aç, sonra Buraya yerleştir'e bas.";
      ciz();
      return;
    }
    if (durum !== 'hata' && hedef && ad && harf(ad) === harf(hedef) && !otoDenendi.has(yuk.id)) {
      otoDenendi.add(yuk.id);
      yerlestir(false);
      return;
    }
    if (durum === 'hata') return;
    durum = 'sohbet';
    mesaj = ad ? `Açık sohbet: "${ad}".` : 'Sohbet açık.';
    if (hedef && ad && harf(ad) !== harf(hedef)) mesaj += ` Her zamanki "${hedef}" ise onu aç.`;
    ciz();
  }
  setInterval(tick, 500);

  function b64Blob(b64, mime) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: mime });
  }
  function al(y) {
    if (!y || !y.b64 || (yuk && yuk.id === y.id)) return false;
    if (Date.now() - (y.at || 0) > ESKI) return false;
    yuk = { ...y, mime: y.mime || 'image/jpeg' };
    dosya = new File([b64Blob(yuk.b64, yuk.mime)], yuk.ad || 'firsat.jpg', { type: yuk.mime });
    durum = 'bekliyor'; onizleme = null; kapanis = 0;
    tick();
    return true;
  }
  chrome.runtime.onMessage.addListener((m, _s, send) => {
    if (!m || m.hedef !== 'wa' || m.tip !== 'yuk') return;
    al(m.yuk);
    send({ ok: true });
  });
  chrome.runtime.sendMessage({ type: 'wa-al' }).then((c) => { if (c && c.sonuc) al(c.sonuc); }).catch(() => {});
})();
