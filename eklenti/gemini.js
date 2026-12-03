// Fırsat Stüdyosu → Gemini web (Plus aboneliği): uygulamanın bu iş için açtığı sekmede istemi ve
// referans görselleri gönderir, üretilen görseli bulup uygulamaya geri yollar.
// Yalnızca eklentinin açtığı sekmede çalışır; kullanıcının kendi Gemini sekmelerine dokunmaz.
(() => {
  if (window.__firsatGemini) return;
  window.__firsatGemini = true;

  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const harf = (s) => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');
  const gorunur = (el) => !!el && el.isConnected && el.getClientRects().length > 0;
  const kayit = [];
  let is = null;
  let iptal = false;

  class IsHatasi extends Error { constructor(kod, mesaj) { super(mesaj); this.kod = kod; } }
  const durum = (tip, ek = {}) => chrome.runtime.sendMessage({ type: 'gemini-durum', tip, id: is && is.id, ...ek }).catch(() => {});
  function ilerleme(kod, metin) {
    kayit.push(`${new Date().toISOString().slice(11, 19)} ${kod}`);
    durum('ilerleme', { kod, metin });
    panelYaz(metin);
  }

  // ---------- Bu sekmede çalıştığını gösteren küçük kutu
  let kok = null;
  function panelYaz(metin, hata = false) {
    if (!kok) {
      const host = document.createElement('div');
      host.id = 'firsat-gemini';
      host.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;';
      kok = host.attachShadow({ mode: 'open' });
      kok.innerHTML = `<style>
        .k { box-sizing: border-box; width: 320px; padding: 14px 16px; border-radius: 14px; font: 14px/1.45 "Segoe UI", system-ui, sans-serif;
          background: #0C1726; color: #EEF3FA; border: 1px solid #2E4A72; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
        .k.h { border-color: #FF4B3E; }
        b { display: block; color: #FFC629; font-size: 13px; margin-bottom: 4px; }
        p { margin: 0 0 10px; }
        button { font: inherit; font-weight: 600; padding: 6px 14px; border-radius: 16px; border: 1px solid #2E4A72; background: #112037; color: #EEF3FA; cursor: pointer; }
        button:focus-visible { outline: 2px solid #FFC629; outline-offset: 2px; }
      </style><div class="k" role="status"><b>Fırsat Stüdyosu</b><p></p><button type="button">Durdur</button></div>`;
      kok.querySelector('button').addEventListener('click', () => {
        iptal = true;
        chrome.runtime.sendMessage({ type: 'gemini-durdur', id: is && is.id }).catch(() => {});
      });
      document.documentElement.append(host);
    }
    kok.querySelector('p').textContent = metin;
    kok.querySelector('.k').classList.toggle('h', hata);
  }

  // ---------- Gemini sayfasını tanıma (birkaç seçici: sayfa değişirse biri tutsun)
  function editorBul() {
    for (const q of ['rich-textarea div[contenteditable="true"]', 'div.ql-editor[contenteditable="true"]', 'div[contenteditable="true"][role="textbox"]']) {
      const el = document.querySelector(q);
      if (el) return el;
    }
    return null;
  }
  const GONDER = 'button[data-test-id="send-button"], button.send-button, button[aria-label*="Send" i], button[aria-label*="Gönder" i]';
  const DURDUR = 'button[aria-label*="Stop" i], button[aria-label*="Durdur" i], button[aria-label*="Interrupt" i], [data-test-id="stop-button"], button.stop';
  const ONIZLEME = '[data-test-id="image-preview"], uploader-file-preview, .file-preview-container, .attachment-preview, img[src^="blob:"]';
  function gonderBul(ed) {
    const adaylar = [...document.querySelectorAll(GONDER)].filter((b) => gorunur(b) && !b.closest('#firsat-gemini'));
    if (!ed || adaylar.length < 2) return adaylar[0] || null;
    // Birden çok aday varsa yazı kutusuna en yakın olanı
    const r = ed.getBoundingClientRect();
    return adaylar.sort((a, b) => Math.abs(a.getBoundingClientRect().bottom - r.bottom) - Math.abs(b.getBoundingClientRect().bottom - r.bottom))[0];
  }
  const etkin = (b) => !!b && !b.disabled && b.getAttribute('aria-disabled') !== 'true';
  const uretiyor = () => [...document.querySelectorAll(DURDUR)].some(gorunur);
  const onizlemeSayisi = () => [...document.querySelectorAll(ONIZLEME)].filter((e) => !e.closest('user-query, .user-query, #firsat-gemini')).length;
  // Gemini'nin çizdiği görseller: Google'ın görsel sunucusunda, kullanıcı mesajının dışında, profil resmi değil
  function sonucGorselleri() {
    return [...document.querySelectorAll('img')].filter((i) => {
      const src = i.currentSrc || i.src || '';
      if (!/^https:\/\/[a-z0-9.-]*googleusercontent\.com\//i.test(src)) return false;
      if (/googleusercontent\.com\/a[-/]/i.test(src)) return false; // hesap resmi
      if (i.closest('user-query, .user-query, [data-test-id*="user-query"], #firsat-gemini')) return false;
      // Sayfada Gemini yanıt kutuları varsa görsel onlardan birinin içinde olmalı (kendi yüklediğimiz referanslar değil)
      if (document.querySelector('model-response') && !i.closest('model-response, response-container, .response-container, generated-image, single-image')) return false;
      const w = Math.max(i.naturalWidth || 0, i.width || 0, i.getBoundingClientRect().width || 0);
      return w === 0 || w >= 120; // arka sekmede henüz yüklenmemiş olabilir (0); küçük simgeler değil
    });
  }
  const tamBoy = (src) => (/=[a-zA-Z0-9_-]+$/.test(src) ? src.replace(/=[a-zA-Z0-9_-]+$/, '=s0') : `${src}=s0`);
  function sonYanitMetni() {
    const y = [...document.querySelectorAll('model-response, .model-response-text, message-content')].pop();
    return String((y && y.innerText) || '').trim().replace(/\s+/g, ' ').slice(0, 300);
  }
  function teshis() {
    const btn = [...document.querySelectorAll('button')].filter(gorunur).slice(-14)
      .map((b) => `${b.getAttribute('aria-label') || ''}|${b.className.toString().split(' ').slice(0, 2).join('.')}|${b.dataset.testId || ''}`.slice(0, 60));
    return {
      adres: location.href.slice(0, 80),
      adimlar: kayit.slice(-12),
      editor: !!editorBul(),
      onizleme: onizlemeSayisi(),
      googleGorsel: sonucGorselleri().length,
      yanit: document.querySelectorAll('model-response').length,
      dugmeler: btn,
      yanitMetni: sonYanitMetni().slice(0, 160),
    };
  }

  // ---------- Adımlar
  async function bekleBul(fn, sure, kod, mesaj) {
    const bitis = Date.now() + sure;
    while (Date.now() < bitis) {
      if (iptal) throw new IsHatasi('iptal', 'Durduruldu.');
      const v = fn();
      if (v) return v;
      await bekle(250);
    }
    throw new IsHatasi(kod, mesaj);
  }
  function girisYok() {
    if (/accounts\.google\.com/.test(location.href)) return true;
    return !editorBul() && !!document.querySelector('a[href*="accounts.google.com/ServiceLogin"], a[href*="accounts.google.com/v3/signin"]');
  }
  async function gorselAraci() {
    // "Görsel oluştur" aracını seç; bulunamazsa istem yine görsel ister
    try {
      const secili = document.querySelector('button.toolbox-drawer-item-deselect-button');
      if (secili && /image|görsel|görüntü|resim/i.test(secili.innerText || '')) return true;
      const ac = document.querySelector('button.toolbox-drawer-button, button[aria-label="Tools"], button[aria-label="Araçlar"]');
      if (!ac) return false;
      ac.click();
      await bekle(700);
      const oge = [...document.querySelectorAll('button.toolbox-drawer-item-list-button, [role="menuitem"], [role="menuitemcheckbox"]')]
        .find((b) => /create image|images|görsel oluştur|görüntü oluştur|resim oluştur/i.test(b.innerText || ''));
      if (oge) { oge.click(); await bekle(600); return true; }
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      return false;
    } catch (e) { return false; }
  }
  function sonaGit(ed) {
    try {
      const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    } catch (e) { /* seçim yok */ }
  }
  async function metinYaz(ed, metin) {
    ed.focus(); sonaGit(ed);
    try { document.execCommand('insertText', false, metin); } catch (e) { /* aşağıda yedek */ }
    await bekle(400);
    const yeterli = () => harf(ed.innerText).length >= harf(metin).length * 0.6;
    if (yeterli()) return true;
    if (!harf(ed.innerText).length) {
      const d = new DataTransfer(); d.setData('text/plain', metin);
      ed.focus();
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
      await bekle(400);
    }
    return yeterli();
  }
  async function gorselleriEkle(ed, dosyalar) {
    if (!dosyalar.length) return;
    const ilk = onizlemeSayisi();
    const beklenen = () => onizlemeSayisi() >= ilk + dosyalar.length;
    // 1) Yapıştır: Gemini Ctrl+V ile gelen görselleri ekler
    for (const f of dosyalar) {
      const d = new DataTransfer(); d.items.add(f);
      ed.focus();
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
      await bekle(700);
    }
    try { await bekleBul(beklenen, 8000, 'x', ''); return; } catch (e) { if (iptal) throw e; }
    // 2) Sürükle-bırak
    if (onizlemeSayisi() === ilk) {
      const alan = ed.closest('input-area-v2, .input-area, .text-input-field, form') || ed;
      const d = new DataTransfer(); dosyalar.forEach((f) => d.items.add(f));
      for (const t of ['dragenter', 'dragover', 'drop']) alan.dispatchEvent(new DragEvent(t, { dataTransfer: d, bubbles: true, cancelable: true }));
      try { await bekleBul(beklenen, 8000, 'x', ''); return; } catch (e) { if (iptal) throw e; }
    }
    // 3) Sayfadaki dosya seçici
    const giris = [...document.querySelectorAll('input[type="file"]')].find((i) => !i.closest('#firsat-gemini'));
    if (giris && onizlemeSayisi() === ilk) {
      const d = new DataTransfer(); dosyalar.forEach((f) => d.items.add(f));
      giris.files = d.files;
      giris.dispatchEvent(new Event('change', { bubbles: true }));
      try { await bekleBul(beklenen, 10000, 'x', ''); return; } catch (e) { if (iptal) throw e; }
    }
    if (onizlemeSayisi() === ilk) throw new IsHatasi('gorsel-eklenemedi', 'Referans görseller Gemini\'ye eklenemedi.');
  }
  async function gonder(ed) {
    // Görseller yüklenirken Gönder düğmesi kapalıdır; açılmasını bekle
    const btn = await bekleBul(() => { const b = gonderBul(ed); return etkin(b) ? b : null; }, 60000, 'gonder-yok', 'Gemini\'nin Gönder düğmesi bulunamadı ya da açılmadı.');
    const once = document.querySelectorAll('user-query').length;
    btn.click();
    const gitti = () => uretiyor() || document.querySelectorAll('user-query').length > once || harf(ed.innerText).length < 5;
    try { await bekleBul(gitti, 6000, 'x', ''); return; } catch (e) { if (iptal) throw e; }
    // Yedek: Enter
    ed.focus();
    ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    await bekleBul(gitti, 6000, 'gonderilemedi', 'İstem Gemini\'ye gönderilemedi.');
  }
  async function sonucBekle(once) {
    const basla = Date.now();
    let gosterildi = false, uretimGoruldu = false, bosSure = 0, ilkGorsel = 0;
    while (Date.now() - basla < 240000) {
      if (iptal) throw new IsHatasi('iptal', 'Durduruldu.');
      const sur = uretiyor();
      if (sur) { uretimGoruldu = true; bosSure = 0; }
      const yeni = sonucGorselleri().filter((i) => !once.has(i));
      if (yeni.length) {
        ilkGorsel = ilkGorsel || Date.now();
        // Üretim bittiyse ya da görsel bir süredir duruyorsa al
        if ((!sur && Date.now() - ilkGorsel > 1500) || Date.now() - ilkGorsel > 20000) return yeni[yeni.length - 1];
      } else if (uretimGoruldu && !sur) {
        bosSure += 500;
        // Yanıt bitti ama görsel yok: Gemini yazıyla cevap vermiş olabilir
        if (bosSure > 8000) {
          const m = sonYanitMetni();
          throw new IsHatasi('yazi-dondu', m ? `Gemini görsel yerine şunu yazdı: “${m.slice(0, 220)}”` : 'Gemini görsel üretmedi.');
        }
      }
      // Arka sekmede sayfa çizimi yavaşlayabilir: bir dakika sonra sekmeyi görünür yap
      if (!gosterildi && Date.now() - basla > 60000 && !yeni.length) {
        gosterildi = true;
        chrome.runtime.sendMessage({ type: 'gemini-goster', id: is.id, neden: 'yavas' }).catch(() => {});
        panelYaz('Arka planda yavaş ilerledi; bu sekmede devam ediyor. Görsel çıkınca kendiliğinden uygulamaya gider.');
      }
      await bekle(500);
    }
    throw new IsHatasi('zaman-asimi', 'Gemini 4 dakikada görsel üretmedi.');
  }
  async function sayfadaIndir(img) {
    // Arka plan indiremezse: görseli sayfada yükleyip tuvale çiz (sunucu izin verirse)
    for (const src of [tamBoy(img.currentSrc || img.src), img.currentSrc || img.src]) {
      try {
        const r = await fetch(src, { credentials: 'include' });
        if (r.ok) { const b = await r.blob(); if (/^image\//.test(b.type) && b.size > 4000) return b; }
      } catch (e) { /* sonraki yol */ }
      try {
        const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src;
        await im.decode();
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext('2d').drawImage(im, 0, 0);
        const b = await new Promise((res) => c.toBlob(res, 'image/png'));
        if (b) return b;
      } catch (e) { /* sonraki yol */ }
    }
    return null;
  }
  const blobB64 = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

  async function calistir() {
    panelYaz('Gemini hazırlanıyor…');
    const ed = await bekleBul(() => (girisYok() ? 'giris' : editorBul()), 30000, 'editor-yok', 'Gemini\'nin yazı kutusu bulunamadı.');
    if (ed === 'giris') throw new IsHatasi('giris', 'Bu Chrome\'da Gemini\'ye giriş yapılmamış. Açılan sekmede Google hesabınla giriş yap, sonra yeniden dene.');
    await bekle(800);
    if (is.arac !== false) { ilerleme('arac', 'Görsel oluşturma aracı seçiliyor…'); await gorselAraci(); }
    ilerleme('metin', 'İstem yazılıyor…');
    if (!(await metinYaz(ed, is.prompt))) throw new IsHatasi('metin-yazilamadi', 'İstem Gemini\'nin yazı kutusuna yazılamadı.');
    const dosyalar = (is.gorseller || []).map((g, i) => {
      const bin = atob(g.b64); const u = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      return new File([u], g.ad || `referans-${i + 1}.jpg`, { type: g.mime || 'image/jpeg' });
    });
    if (dosyalar.length) { ilerleme('gorseller', `${dosyalar.length} referans görsel ekleniyor…`); await gorselleriEkle(ed, dosyalar); }
    const once = new Set(sonucGorselleri());
    ilerleme('gonder', 'Gönderiliyor…');
    await gonder(ed);
    ilerleme('ciziyor', 'Gemini görseli çiziyor…');
    const img = await sonucBekle(once);
    ilerleme('indiriliyor', 'Görsel uygulamaya aktarılıyor…');
    const src = img.currentSrc || img.src;
    const c = await chrome.runtime.sendMessage({ type: 'gemini-gorsel', id: is.id, urls: [tamBoy(src), src] });
    if (c && c.sonuc) { panelYaz('Görsel uygulamaya gönderildi.'); return; }
    const b = await sayfadaIndir(img);
    if (!b) throw new IsHatasi('indirilemedi', 'Görsel Gemini\'den alınamadı.');
    await chrome.runtime.sendMessage({ type: 'gemini-gorsel-veri', id: is.id, b64: await blobB64(b), mime: b.type || 'image/png' });
    panelYaz('Görsel uygulamaya gönderildi.');
  }

  async function basla(gelen) {
    if (!gelen || (is && is.id === gelen.id)) return;
    is = gelen; iptal = false;
    try {
      await calistir();
    } catch (e) {
      const kod = (e && e.kod) || 'hata';
      if (kod === 'iptal') { panelYaz('Durduruldu.'); return; }
      panelYaz(`${e.message || e} Bu sekmede kendin devam edebilirsin; görsel çıkınca kendiliğinden uygulamaya gider.`, true);
      durum('hata', { kod, metin: e.message || String(e), teshis: teshis() });
      // Kullanıcı elle tamamlarsa da yakala
      if (kod !== 'giris') elleDevam();
    }
  }
  async function elleDevam() {
    const once = new Set(sonucGorselleri());
    const bitis = Date.now() + 10 * 60000;
    while (Date.now() < bitis && !iptal) {
      await bekle(1000);
      const yeni = sonucGorselleri().filter((i) => !once.has(i));
      if (yeni.length && !uretiyor()) {
        const img = yeni[yeni.length - 1];
        const src = img.currentSrc || img.src;
        const c = await chrome.runtime.sendMessage({ type: 'gemini-gorsel', id: is.id, urls: [tamBoy(src), src] }).catch(() => null);
        if (!(c && c.sonuc)) {
          const b = await sayfadaIndir(img);
          if (b) await chrome.runtime.sendMessage({ type: 'gemini-gorsel-veri', id: is.id, b64: await blobB64(b), mime: b.type || 'image/png' }).catch(() => {});
        }
        panelYaz('Görsel uygulamaya gönderildi.');
        return;
      }
    }
  }

  chrome.runtime.onMessage.addListener((m, _s, send) => {
    if (!m || m.hedef !== 'gemini') return;
    if (m.tip === 'iptal') { iptal = true; send({ ok: true }); return; }
    if (m.tip === 'is') { basla(m.is); send({ ok: true }); }
  });
  chrome.runtime.sendMessage({ type: 'gemini-is-al' }).then((c) => { if (c && c.sonuc) basla(c.sonuc); }).catch(() => {});
})();
