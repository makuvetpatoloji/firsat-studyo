// Fırsat Stüdyosu → Gemini web (kullanıcının kendi Gemini hesabı): uygulamanın bu iş için açtığı sekmede
// istemi ve referans görselleri gönderir, üretilen görseli bulup uygulamaya geri yollar.
// Yalnızca eklentinin açtığı sekmede çalışır; kullanıcının kendi Gemini sekmelerine dokunmaz.
// Görseller hep aynı Gemini sohbetine yazılır: ilk işte açılan sohbetin adresi eklentide saklanır.
(() => {
  if (window.__firsatGemini) return;
  window.__firsatGemini = true;

  const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
  const harf = (s) => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');
  const gorunur = (el) => !!el && el.isConnected && el.getClientRects().length > 0;
  const yazisi = (el) => String((el && (el.innerText || el.textContent)) || '').trim();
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
  // Yazı kutusu Quill editörü; yanındaki gizli .ql-clipboard da yazılabilir görünür, o atlanır.
  const EDITOR_SECICILERI = [
    'input-area-v2 rich-textarea .ql-editor[contenteditable="true"]',
    'rich-textarea .ql-editor[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    '.ql-editor[contenteditable="true"]',
    '[contenteditable="true"][role="textbox"]',
    'input-area-v2 textarea',
  ];
  function editorAdaylari() {
    const hepsi = new Set();
    for (const q of EDITOR_SECICILERI) {
      for (const e of document.querySelectorAll(q)) if (!e.classList.contains('ql-clipboard') && !e.closest('#firsat-gemini')) hepsi.add(e);
    }
    return [...hepsi];
  }
  function editorGorunur(e) {
    if (!e || !e.isConnected) return false;
    const r = e.getBoundingClientRect();
    return r.width > 40 && r.height > 8 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden';
  }
  // Görünen kutu; arka sekmede boyut 0 gelirse en azından gizlenmemiş olan
  function editorBul() {
    const a = editorAdaylari();
    return a.find(editorGorunur) || a.find((e) => e.getClientRects().length > 0) || null;
  }
  const icerik = (e) => (!e ? '' : e.tagName === 'TEXTAREA' ? e.value : e.innerText);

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
  const etkin = (b) => !!b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.classList.contains('mat-mdc-button-disabled');
  const uretiyor = () => [...document.querySelectorAll(DURDUR)].some(gorunur);
  const onizlemeSayisi = () => [...document.querySelectorAll(ONIZLEME)].filter((e) => !e.closest('user-query, .user-query, #firsat-gemini')).length;
  const sonSorgu = () => { const q = document.querySelectorAll('user-query'); return q.length ? q[q.length - 1] : null; };
  // Gemini'nin çizdiği görseller. Eski görünüm: Google'ın görsel sunucusundan (googleusercontent) adres;
  // Aralık 2026 görünümü: görsel sayfaya indirilip blob: adresiyle gösteriliyor. İkisi de alınır.
  // Kullanıcı mesajındaki ve yazı kutusundaki görseller, hesap resmi ve küçük simgeler alınmaz.
  // Sohbet uzun olduğundan eski yanıtların görselleri de sayfada: sorgudanSonra ile yalnızca son mesajdan sonrakiler.
  const YANIT_KABI = 'model-response, response-container, .response-container, generated-image, single-image';
  function kaynakTuru(src) {
    if (/^blob:/.test(src)) return 'blob';
    if (/^data:image\//.test(src)) return 'data';
    if (/^https:\/\/[a-z0-9.-]*googleusercontent\.com\//i.test(src)) return 'guc';
    if (/^https:\/\//.test(src)) return 'https';
    return '';
  }
  const genislik = (i) => Math.max(i.naturalWidth || 0, i.width || 0, i.getBoundingClientRect().width || 0);
  function sonucGorselleri({ sorgudanSonra = false } = {}) {
    const sorgu = sorgudanSonra ? sonSorgu() : null;
    const yanitVar = !!document.querySelector('model-response');
    return [...document.querySelectorAll('img')].filter((i) => {
      const src = i.currentSrc || i.src || '';
      const tur = kaynakTuru(src);
      if (!tur) return false;
      if (/googleusercontent\.com\/a[-/]/i.test(src)) return false; // hesap resmi
      if (i.closest('user-query, .user-query, [data-test-id*="user-query"], #firsat-gemini, input-area-v2, .input-area')) return false;
      const kapta = !!i.closest(YANIT_KABI);
      // googleusercontent: yanıt kutusu varsa onun içinde olmalı; blob/data/diğer adresler yalnızca yanıt kutusunda
      if (tur === 'guc' ? (yanitVar && !kapta) : !kapta) return false;
      if (sorgu && !(sorgu.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
      const w = genislik(i);
      // googleusercontent arka sekmede henüz yüklenmemiş olabilir (0); diğerlerinde boyut belli olmalı (kaynak simgeleri değil)
      return tur === 'guc' ? (w === 0 || w >= 120) : w >= 200;
    });
  }
  const tamBoy = (src) => (kaynakTuru(src) !== 'guc' ? src : /=[a-zA-Z0-9_-]+$/.test(src) ? src.replace(/=[a-zA-Z0-9_-]+$/, '=s0') : `${src}=s0`);
  function sonYanitMetni() {
    const y = [...document.querySelectorAll('model-response, .model-response-text, message-content')].pop();
    return String((y && y.innerText) || '').trim().replace(/\s+/g, ' ').slice(0, 300);
  }

  // ---------- "+" menüsü (yeni görünüm: "Yükleme ve araçlar"; eski görünüm: "Araçlar")
  const ARAC_MENUSU = 'button[aria-label="Yükleme ve araçlar"], button[aria-label="Upload and tools"], input-area-v2 button[aria-label*="araçlar" i], input-area-v2 button[aria-label*="tools" i], button.toolbox-drawer-button, button[aria-label="Tools"], button[aria-label="Araçlar"]';
  const MENU = '.cdk-overlay-pane [role="menu"], .cdk-overlay-pane .mat-mdc-menu-panel, .cdk-overlay-pane .toolbox-drawer-menu';
  const GORSEL_ARACI = /görüntü oluştur|görsel oluştur|resim oluştur|create image|generate image|^\s*resimler\s*$|^\s*images\s*$/i;
  const SECILI_ARAC = /(resimler|görüntü|görsel|resim|image).*(seçimini kaldır|deselect)/i;
  const menuAcik = () => [...document.querySelectorAll(MENU)].some(gorunur);
  async function menuAc() {
    if (menuAcik()) return true;
    const d = [...document.querySelectorAll(ARAC_MENUSU)].find((b) => gorunur(b) && !b.closest('#firsat-gemini'));
    if (!d) return false;
    d.click();
    for (let i = 0; i < 10 && !menuAcik(); i++) await bekle(200);
    await bekle(300);
    return menuAcik() || !!document.querySelector('button.toolbox-drawer-item-list-button');
  }
  async function menuKapat() {
    for (let i = 0; i < 2 && menuAcik(); i++) {
      const a = document.activeElement;
      const hedef = a && a !== document.body ? a : (document.querySelector(MENU) || document.body);
      hedef.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
      await bekle(300);
      const arka = document.querySelector('.cdk-overlay-backdrop');
      if (menuAcik() && arka) { arka.click(); await bekle(300); }
    }
  }
  const kapali = (b) => b.disabled || b.getAttribute('aria-disabled') === 'true' || b.classList.contains('disabled');
  // Gönder düğmesine gerçek bir tıklama gibi: işaretçi ve fare olayları, sonra click
  function tikla(el) {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    const isaretci = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', { ...isaretci, buttons: 1 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup', isaretci));
    el.dispatchEvent(new MouseEvent('mouseup', o));
    el.click();
  }
  function enterBas(ed) {
    ed.focus(); sonaGit(ed);
    const o = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true };
    ed.dispatchEvent(new KeyboardEvent('keydown', o));
    ed.dispatchEvent(new KeyboardEvent('keyup', o));
  }
  // Referans görseller yüklenirken yazı kutusunun çevresinde ilerleme göstergesi döner
  const YUKLEME = 'input-area-v2 [role="progressbar"], input-area-v2 mat-progress-spinner, input-area-v2 mat-spinner, input-area-v2 .mat-mdc-progress-spinner, uploader-file-preview [role="progressbar"]';
  const yukleniyor = () => [...document.querySelectorAll(YUKLEME)].some(gorunur);
  async function yuklemeBitsin() {
    if (!yukleniyor()) return;
    kayit.push('yükleme bekleniyor');
    try { await bekleBul(() => !yukleniyor(), 45000, 'x', ''); } catch (e) { if (iptal) throw e; }
    await bekle(500);
  }
  // Gemini'nin alt köşede gösterdiği kısa uyarı (ör. "dosyalar yükleniyor", "sınıra ulaştın")
  function sayfaBildirimi() {
    const b = [...document.querySelectorAll('mat-snack-bar-container, simple-snack-bar, .mat-mdc-snack-bar-label, [role="alert"]')].filter((e) => gorunur(e) && !e.closest('#firsat-gemini')).pop();
    return b ? yazisi(b).replace(/\s+/g, ' ').slice(0, 160) : '';
  }

  function teshis() {
    const kisa = (el) => (el && el.tagName ? `${el.tagName.toLowerCase()}.${String(el.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')}` : '-');
    const btn = [...document.querySelectorAll('button')].filter(gorunur).slice(-14)
      .map((b) => `${b.getAttribute('aria-label') || ''}|${b.className.toString().split(' ').slice(0, 2).join('.')}|${b.dataset.testId || ''}`.slice(0, 60));
    return {
      adres: location.href.slice(0, 80),
      surum: chrome.runtime.getManifest().version,
      sohbet: (is && is.sohbet) || '',
      gorunurluk: document.visibilityState,
      odak: document.hasFocus(),
      aktif: kisa(document.activeElement),
      adimlar: kayit.slice(-14),
      editorler: editorAdaylari().map((e) => `${kisa(e)}|${e.isConnected ? 'bağlı' : 'kopuk'}|${editorGorunur(e) ? 'görünür' : 'gizli'}|${harf(icerik(e)).length}`),
      menuAcik: menuAcik(),
      gonderDugmesi: (() => { const b = gonderBul(editorBul()); return b ? `${b.getAttribute('aria-label') || ''}|${etkin(b) ? 'açık' : 'kapalı'}|${String(b.className || '').split(' ').filter((c) => /disabled|send|stop/i.test(c)).join('.')}` : 'yok'; })(),
      yukleniyor: yukleniyor(),
      bildirim: sayfaBildirimi(),
      pencere: !!document.querySelector('mat-dialog-container'),
      onizleme: onizlemeSayisi(),
      googleGorsel: sonucGorselleri().length,
      yanitGorselleri: (() => {
        const y = [...document.querySelectorAll('model-response')].pop();
        if (!y) return [];
        return [...y.querySelectorAll('img, canvas')].slice(-6).map((e) => {
          const r = e.getBoundingClientRect();
          if (e.tagName === 'CANVAS') return `canvas|${e.width}x${e.height}|${Math.round(r.width)}`;
          const src = e.currentSrc || e.src || '';
          return `${kaynakTuru(src) || src.slice(0, 16) || 'boş'}|${e.naturalWidth}x${e.naturalHeight}|${Math.round(r.width)}|${String(e.className || '').split(' ').slice(0, 2).join('.')}`;
        });
      })(),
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
  const GIRIS_MESAJI = 'Bu Chrome\'da Gemini\'ye giriş yapılmamış. Açılan sekmede Google hesabınla giriş yap, sonra yeniden dene.';
  function girisYok() {
    if (/accounts\.google\.com/.test(location.href)) return true;
    return !editorBul() && !!document.querySelector('a[href*="accounts.google.com/ServiceLogin"], a[href*="accounts.google.com/v3/signin"]');
  }
  // Sayfa açılırken yazı kutusu yeniden çizilebilir: aynı kutu bir süre yerinde kalınca hazır say
  async function editorHazir(sure) {
    let son = null, beri = 0;
    const e = await bekleBul(() => {
      if (girisYok()) return 'giris';
      const ed = editorBul();
      if (ed !== son) { son = ed; beri = Date.now(); return null; }
      return ed && document.readyState === 'complete' && Date.now() - beri >= 1200 ? ed : null;
    }, sure, 'editor-yok', 'Gemini\'nin yazı kutusu bulunamadı.');
    if (e === 'giris') throw new IsHatasi('giris', GIRIS_MESAJI);
    return e;
  }
  async function gorselAraci() {
    // "Görüntü oluştur" aracını seç; bulunamazsa istem yine görsel ister
    try {
      const eski = document.querySelector('button.toolbox-drawer-item-deselect-button');
      if (eski && GORSEL_ARACI.test(yazisi(eski))) return true;
      // Araç zaten seçiliyse menüye dokunma (yeniden tıklamak seçimi kaldırır)
      if ([...document.querySelectorAll('input-area-v2 button[aria-label], .input-area button[aria-label]')].some((b) => gorunur(b) && SECILI_ARAC.test(b.getAttribute('aria-label') || ''))) return true;
      if (!(await menuAc())) return false;
      const oge = [...document.querySelectorAll('button.toolbox-drawer-item-list-button, [role="menuitemcheckbox"], [role="menuitem"]')]
        .find((b) => gorunur(b) && GORSEL_ARACI.test(yazisi(b) || b.getAttribute('aria-label') || ''));
      // Giriş yapılmamışsa araçlar kapalıdır ve menüde "oturum açın" şeridi çıkar
      if (oge && kapali(oge) && document.querySelector('[data-test-id="sign-out-banner"]')) { await menuKapat(); throw new IsHatasi('giris', GIRIS_MESAJI); }
      let secili = !!oge && oge.getAttribute('aria-checked') === 'true';
      if (oge && !secili && !kapali(oge)) { oge.click(); secili = true; await bekle(700); }
      await menuKapat();
      return secili;
    } catch (e) {
      if (e instanceof IsHatasi) throw e;
      try { await menuKapat(); } catch (x) { /* yok */ }
      return false;
    }
  }
  function sonaGit(e) {
    try {
      if (e.tagName === 'TEXTAREA') { e.setSelectionRange(e.value.length, e.value.length); return; }
      const r = document.createRange(); r.selectNodeContents(e); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    } catch (x) { /* seçim yok */ }
  }
  function hepsiniSec(e) {
    e.focus();
    try {
      if (e.tagName === 'TEXTAREA') { e.select(); return; }
      const r = document.createRange(); r.selectNodeContents(e);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    } catch (x) { /* seçim yok */ }
  }
  // Her denemede yazı kutusu yeniden bulunur: Gemini kutuyu yeniden çizdiyse eski kutuya yazılmaz.
  async function metinYaz(metin) {
    const hedef = harf(metin).length;
    const yeterli = (e) => !!e && harf(icerik(e)).length >= hedef * 0.6;
    for (let deneme = 1; deneme <= 3; deneme++) {
      if (iptal) throw new IsHatasi('iptal', 'Durduruldu.');
      let ed = editorBul();
      if (!ed) { kayit.push(`yazma ${deneme}: kutu yok`); await bekle(1500); continue; }
      if (yeterli(ed)) return ed;
      // Kutuda eski ya da yarım yazı kaldıysa temizle
      if (harf(icerik(ed)).length) { hepsiniSec(ed); try { document.execCommand('delete'); } catch (x) { /* yok */ } await bekle(250); }
      // 1) Tarayıcının kendi yazma komutu
      ed.focus(); sonaGit(ed);
      try { document.execCommand('insertText', false, metin); } catch (x) { /* sonraki yol */ }
      await bekle(500);
      ed = editorBul() || ed;
      if (yeterli(ed)) return ed;
      // 2) Yapıştırma olayı
      if (!harf(icerik(ed)).length) {
        const d = new DataTransfer(); d.setData('text/plain', metin);
        ed.focus(); sonaGit(ed);
        ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
        await bekle(500);
        ed = editorBul() || ed;
        if (yeterli(ed)) return ed;
      }
      // 3) Satırları doğrudan kutuya koy; editör değişikliği kendisi okur
      if (!harf(icerik(ed)).length) {
        if (ed.tagName === 'TEXTAREA') Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ed, metin);
        else ed.replaceChildren(...metin.split('\n').map((satir) => { const p = document.createElement('p'); if (satir) p.textContent = satir; else p.append(document.createElement('br')); return p; }));
        ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: metin }));
        await bekle(600);
        ed = editorBul() || ed;
        if (yeterli(ed)) return ed;
      }
      kayit.push(`yazma ${deneme}: tutmadı (${harf(icerik(ed)).length}/${hedef})`);
      await bekle(1500);
    }
    return null;
  }
  function dosyaGirdisi() {
    const hepsi = [...document.querySelectorAll('input[type="file"]')].filter((i) => !i.closest('#firsat-gemini'));
    return hepsi.find((i) => /image/.test(i.accept || '')) || hepsi[0] || null;
  }
  async function gorselleriEkle(dosyalar) {
    if (!dosyalar.length) return;
    const ilk = onizlemeSayisi();
    const beklenen = () => onizlemeSayisi() >= ilk + dosyalar.length;
    // 1) Yapıştır: Gemini Ctrl+V ile gelen görselleri ekler
    for (const f of dosyalar) {
      const ed = editorBul();
      if (!ed) break;
      const d = new DataTransfer(); d.items.add(f);
      ed.focus();
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
      await bekle(700);
    }
    try { await bekleBul(beklenen, 8000, 'x', ''); return; } catch (e) { if (iptal) throw e; }
    // 2) Sürükle-bırak
    if (onizlemeSayisi() === ilk) {
      const ed = editorBul();
      const alan = (ed && ed.closest('input-area-v2, .input-area, .text-input-field, form')) || document.querySelector('input-area-v2, .xap-uploader-dropzone');
      if (alan) {
        const d = new DataTransfer(); dosyalar.forEach((f) => d.items.add(f));
        for (const t of ['dragenter', 'dragover', 'drop']) alan.dispatchEvent(new DragEvent(t, { dataTransfer: d, bubbles: true, cancelable: true }));
        try { await bekleBul(beklenen, 8000, 'x', ''); return; } catch (e) { if (iptal) throw e; }
      }
    }
    // 3) Sayfadaki dosya seçici (yeni görünümde "+" menüsü açılınca oluşur)
    if (onizlemeSayisi() === ilk) {
      let giris = dosyaGirdisi();
      if (!giris && (await menuAc())) giris = dosyaGirdisi();
      if (giris) {
        const d = new DataTransfer(); dosyalar.forEach((f) => d.items.add(f));
        giris.files = d.files;
        giris.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await menuKapat();
      if (giris) { try { await bekleBul(beklenen, 10000, 'x', ''); return; } catch (e) { if (iptal) throw e; } }
    }
    if (onizlemeSayisi() === ilk) throw new IsHatasi('gorsel-eklenemedi', 'Referans görseller Gemini\'ye eklenemedi.');
  }
  async function gonder() {
    await yuklemeBitsin();
    const sayac = () => document.querySelectorAll('user-query').length;
    const once = sayac();
    const gitti = () => { const e = editorBul(); return uretiyor() || sayac() > once || (!!e && harf(icerik(e)).length < 5); };
    const dene = async (sure) => { try { await bekleBul(gitti, sure, 'x', ''); return true; } catch (e) { if (iptal) throw e; return false; } };
    for (let tur = 1; tur <= 2; tur++) {
      // Görseller yüklenirken Gönder düğmesi kapalı olabilir; açılmasını bekle
      const btn = await bekleBul(() => { const b = gonderBul(editorBul()); return etkin(b) ? b : null; }, 60000, 'gonder-yok', 'Gemini\'nin Gönder düğmesi bulunamadı ya da açılmadı.');
      const gizli = document.visibilityState === 'hidden';
      tikla(btn);
      if (await dene(4000)) { kayit.push(`gönderildi: tık${gizli ? ', arka sekme' : ''}`); return; }
      if (gizli && tur === 1) {
        // Arka sekmede Gemini gönderimi bekletebiliyor: sekmeyi öne al; bekleyen gönderim giderse yeniden basma
        kayit.push(`gönder 1: arka sekmede gitmedi${sayfaBildirimi() ? ' (uyarı: ' + sayfaBildirimi().slice(0, 50) + ')' : ''}`);
        ilerleme('gonder', 'Gemini arka planda göndermedi; sekmesi öne alınıp gönderiliyor…');
        await chrome.runtime.sendMessage({ type: 'gemini-goster', id: is.id, neden: 'gonder' }).catch(() => {});
        try { await bekleBul(() => document.visibilityState === 'visible', 8000, 'x', ''); } catch (e) { if (iptal) throw e; }
        if (await dene(2000)) { kayit.push('gönderildi: sekme öne gelince'); return; }
        continue;
      }
      const ed = editorBul();
      if (ed) enterBas(ed);
      if (await dene(3000)) { kayit.push(`gönderildi: Enter${gizli ? ', arka sekme' : ''}`); return; }
      kayit.push(`gönder ${tur}: gitmedi (${document.visibilityState}${sayfaBildirimi() ? ', uyarı: ' + sayfaBildirimi().slice(0, 50) : ''})`);
      break;
    }
    throw new IsHatasi('gonderilemedi', 'İstem ve görseller Gemini\'de hazır ama gönderim gitmedi: Gönder düğmesine sen bas.');
  }
  // İlk mesajdan sonra adres /app/<sohbet> olur; eklenti bu sohbeti saklar, sonraki görseller de buraya yazılır
  async function sohbetiBildir(gecikme, deneme = 60) {
    if (gecikme) await bekle(gecikme);
    for (let i = 0; i < deneme && !iptal; i++) {
      if (/\/app\/[A-Za-z0-9_-]{6,}/.test(location.pathname)) {
        await chrome.runtime.sendMessage({ type: 'gemini-sohbet', id: is.id, url: location.href.split('#')[0], adlandi: !!is.adlandi }).catch(() => {});
        return;
      }
      if (i < deneme - 1) await bekle(1000);
    }
  }
  async function sonucBekle(once) {
    const basla = Date.now();
    let gosterildi = false, uretimGoruldu = false, bitis = 0, ilkGorsel = 0;
    const goster = (neden, metin) => {
      if (gosterildi) return;
      gosterildi = true;
      kayit.push(`sekme gösterildi: ${neden}`);
      chrome.runtime.sendMessage({ type: 'gemini-goster', id: is.id, neden }).catch(() => {});
      panelYaz(metin);
    };
    while (Date.now() - basla < 240000) {
      if (iptal) throw new IsHatasi('iptal', 'Durduruldu.');
      const sur = uretiyor();
      if (sur) { uretimGoruldu = true; bitis = 0; }
      const yeni = sonucGorselleri({ sorgudanSonra: true }).filter((i) => !once.has(i));
      if (yeni.length) {
        ilkGorsel = ilkGorsel || Date.now();
        // Üretim bittiyse ya da görsel bir süredir duruyorsa al
        if ((!sur && Date.now() - ilkGorsel > 1500) || Date.now() - ilkGorsel > 20000) return yeni[yeni.length - 1];
      } else if (uretimGoruldu && !sur) {
        bitis = bitis || Date.now();
        const m = sonYanitMetni();
        if (Date.now() - bitis > 8000) {
          // Yazısız yanıt: görsel kartı arka sekmede çizilmemiş olabilir; sekmeyi gösterip biraz daha bekle
          if (!m && document.visibilityState === 'hidden') goster('gorsel-cizilmedi', 'Görsel arka planda görünmedi; bu sekmede bekleniyor. Görsel çıkınca kendiliğinden uygulamaya gider.');
          if (!m && Date.now() - bitis < 40000) { await bekle(500); continue; }
          throw new IsHatasi('yazi-dondu', m ? `Gemini görsel yerine şunu yazdı: “${m.slice(0, 220)}”` : 'Gemini yanıt verdi ama görsel sayfada bulunamadı.');
        }
      }
      // Arka sekmede sayfa çizimi yavaşlayabilir: bir dakika sonra sekmeyi görünür yap
      if (Date.now() - basla > 60000 && !yeni.length) goster('yavas', 'Arka planda yavaş ilerledi; bu sekmede devam ediyor. Görsel çıkınca kendiliğinden uygulamaya gider.');
      await bekle(500);
    }
    throw new IsHatasi('zaman-asimi', 'Gemini 4 dakikada görsel üretmedi.');
  }
  async function sayfadaIndir(img) {
    // Arka plan indiremezse ya da görsel blob:/data: adresliyse: sayfada al, olmazsa tuvale çiz
    const src = img.currentSrc || img.src;
    for (const u of [...new Set([tamBoy(src), src])]) {
      try {
        const r = await fetch(u, { credentials: 'include' });
        if (r.ok) { const b = await r.blob(); if (/^image\//.test(b.type) && b.size > 4000) return b; }
      } catch (e) { /* sonraki yol */ }
      try {
        const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u;
        await im.decode();
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext('2d').drawImage(im, 0, 0);
        const b = await new Promise((res) => c.toBlob(res, 'image/png'));
        if (b && b.size > 4000) return b;
      } catch (e) { /* sonraki yol */ }
    }
    return null;
  }
  const blobB64 = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  async function teslimEt(img) {
    // Sekme kapanmadan sohbete ad ver (Gemini kendi başlığını ilk yanıttan sonra koyar; ondan sonra değiştirilir)
    if (is.sohbet !== 'ayri' && !is.adlandi && sohbetAdresiMi(location.href)) {
      ilerleme('ad', `Sohbetin adı "${sohbetBaslik()}" yapılıyor…`);
      is.adlandi = await adlandir();
    }
    ilerleme('indiriliyor', 'Görsel uygulamaya aktarılıyor…');
    await sohbetiBildir(0, 1);
    const src = img.currentSrc || img.src;
    kayit.push(`sonuç: ${kaynakTuru(src)} ${img.naturalWidth}x${img.naturalHeight}`);
    if (kaynakTuru(src) === 'guc' || kaynakTuru(src) === 'https') {
      const c = await chrome.runtime.sendMessage({ type: 'gemini-gorsel', id: is.id, urls: [...new Set([tamBoy(src), src])] }).catch(() => null);
      if (c && c.sonuc) { panelYaz('Görsel uygulamaya gönderildi.'); return; }
    }
    const b = await sayfadaIndir(img);
    if (!b) throw new IsHatasi('indirilemedi', 'Görsel Gemini\'den alınamadı.');
    await chrome.runtime.sendMessage({ type: 'gemini-gorsel-veri', id: is.id, b64: await blobB64(b), mime: b.type || 'image/png' });
    panelYaz('Görsel uygulamaya gönderildi.');
  }

  // ---------- Tek sohbet: Gemini'de "Tekno Yaşam Ürün Görselleri" adlı sohbet
  const sohbetBaslik = () => (is && is.baslik) || 'Tekno Yaşam Ürün Görselleri';
  const sohbetAdresiMi = (u) => /^https:\/\/gemini\.google\.com\/(u\/\d+\/)?app\/[A-Za-z0-9_-]{6,}/.test(String(u || ''));
  const YAN_MENU = 'nav, [role="navigation"], mat-sidenav, side-navigation, side-navigation-v2, bard-sidenav, conversations-list, .conversations-container';
  // Kenar listesindeki sohbetlerden adı tutanın adresi (liste kapalıysa ya da henüz gelmediyse boş)
  function adliSohbetBul() {
    const ad = sohbetBaslik();
    const a = [...document.querySelectorAll('a[href*="/app/"]')].find((x) => !x.closest('#firsat-gemini') && yazisi(x).split('\n').some((t) => t.trim() === ad));
    return a && sohbetAdresiMi(a.href) ? a.href.split('#')[0] : '';
  }
  // Bu sohbetin adı verilmiş mi: kenar listesindeki kendi satırı (varsa kesin), yoksa üst çubuktaki başlık.
  // Listedeki başka bir sohbetin aynı adı sayılmaz (ör. "Yeni sohbete geç" sonrası eski sohbet).
  function adGorunuyor() {
    const ad = sohbetBaslik();
    const id = (location.pathname.match(/\/app\/([A-Za-z0-9_-]+)/) || [])[1];
    const satirlar = id ? [...document.querySelectorAll(`a[href*="/app/${id}"]`)].filter((a) => !a.closest('#firsat-gemini')) : [];
    if (satirlar.length) return satirlar.some((a) => yazisi(a).split('\n').some((t) => t.trim() === ad));
    return [...document.querySelectorAll('a, span, div, h1, h2, button')].some((e) => !e.closest(`#firsat-gemini, input-area-v2, model-response, user-query, ${YAN_MENU}`) && e.childElementCount === 0 && yazisi(e) === ad && gorunur(e));
  }
  async function escape() {
    const a = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body;
    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
    await bekle(300);
  }
  // Gemini'nin "Yeniden adlandır" akışı: sohbet işlemleri menüsü → Yeniden adlandır → ad kutusu → onay.
  // Yalnızca bu adımlara dokunur; Sil, Paylaş gibi öğelere asla basmaz. Bulamazsa bırakır, sonraki işte yeniden dener.
  async function adlandir() {
    const ad = sohbetBaslik();
    try {
      if (adGorunuyor()) return true;
      const etiket = /sohbet işlemleri|sohbet seçenekleri|conversation actions|chat actions|more options for this chat/i;
      let menu = [...document.querySelectorAll('button[aria-label]')].find((b) => gorunur(b) && etiket.test(b.getAttribute('aria-label')) && !b.closest(YAN_MENU));
      if (!menu) {
        // Üst çubukta yoksa kenar listesinde bu sohbetin satırındaki seçenekler düğmesi
        const id = (location.pathname.match(/\/app\/([A-Za-z0-9_-]+)/) || [])[1];
        const satir = id && [...document.querySelectorAll(`a[href*="/app/${id}"]`)].map((a) => a.closest('li, [role="listitem"], .conversation-items-container, .conversation') || a.parentElement).find(Boolean);
        menu = satir && [...satir.querySelectorAll('button[aria-label]')].find((b) => /seçenek|options|işlem|actions|menü|menu/i.test(b.getAttribute('aria-label')));
      }
      if (!menu) { kayit.push('ad: menü yok'); return false; }
      menu.click(); await bekle(700);
      const oge = [...document.querySelectorAll('[role="menuitem"], .cdk-overlay-pane button')].find((b) => gorunur(b) && /^(yeniden adlandır|rename)$/i.test(yazisi(b)));
      if (!oge) { kayit.push('ad: yeniden adlandır yok'); await escape(); return false; }
      oge.click(); await bekle(800);
      const giris = [...document.querySelectorAll('mat-dialog-container input, [role="dialog"] input, .cdk-overlay-pane input, input:focus, [contenteditable="true"]:focus')]
        .find((i) => gorunur(i) && !i.closest('#firsat-gemini, input-area-v2, rich-textarea'));
      if (!giris) { kayit.push('ad: kutu yok'); await escape(); return false; }
      giris.focus();
      if (giris.tagName === 'INPUT') {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(giris, ad);
        giris.dispatchEvent(new Event('input', { bubbles: true }));
      } else { hepsiniSec(giris); document.execCommand('insertText', false, ad); }
      await bekle(300);
      const kap = giris.closest('mat-dialog-container, [role="dialog"], .cdk-overlay-pane') || document;
      const onay = [...kap.querySelectorAll('button')].find((b) => gorunur(b) && etkin(b) && /^(yeniden adlandır|kaydet|rename|save|tamam|ok)$/i.test(yazisi(b)));
      if (onay) onay.click();
      else giris.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      for (let i = 0; i < 8 && !adGorunuyor(); i++) await bekle(300);
      const oldu = adGorunuyor();
      kayit.push(`ad: ${oldu ? 'verildi' : 'doğrulanamadı'}`);
      return oldu;
    } catch (e) {
      kayit.push('ad: hata');
      try { await escape(); } catch (x) { /* yok */ }
      return false;
    }
  }

  // Aynı sohbette önceki ürünlerin görselleri de durur: Gemini yalnızca bu mesaja baksın
  const ORTAK_ONEK = 'NEW, SEPARATE REQUEST: use only the instructions and photos in this message. Ignore all earlier messages and images in this chat.';
  async function calistir() {
    panelYaz('Gemini hazırlanıyor…');
    await editorHazir(45000);
    if (is.sohbet === 'yeni' && is.adAra !== false && !sohbetAdresiMi(location.href)) {
      // Eklenti ya da uygulama sohbetin adresini unuttuysa: kenar listesinde adıyla ara (liste geç gelebilir)
      let bulunan = '';
      for (let i = 0; i < 6 && !bulunan; i++) { bulunan = adliSohbetBul(); if (!bulunan) await bekle(500); }
      if (bulunan) {
        kayit.push('adlı sohbet bulundu');
        panelYaz(`"${sohbetBaslik()}" sohbeti açılıyor…`);
        await chrome.runtime.sendMessage({ type: 'gemini-sohbet-bulundu', id: is.id, url: bulunan }).catch(() => {});
        location.assign(bulunan);
        throw new IsHatasi('yonlendi', '');
      }
    }
    if (is.arac !== false) {
      ilerleme('arac', 'Görsel oluşturma aracı seçiliyor…');
      if (!(await gorselAraci())) kayit.push('araç seçilemedi');
      // Araç seçilince yazı kutusu yeniden çizilebilir
      await editorHazir(15000);
    }
    ilerleme('metin', 'İstem yazılıyor…');
    const istem = is.sohbet === 'ortak' ? `${ORTAK_ONEK}\n\n${is.prompt}` : is.prompt;
    if (!(await metinYaz(istem))) throw new IsHatasi('metin-yazilamadi', 'İstem Gemini\'nin yazı kutusuna yazılamadı.');
    const dosyalar = (is.gorseller || []).map((g, i) => {
      const bin = atob(g.b64); const u = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      return new File([u], g.ad || `referans-${i + 1}.jpg`, { type: g.mime || 'image/jpeg' });
    });
    if (dosyalar.length) { ilerleme('gorseller', `${dosyalar.length} referans görsel ekleniyor…`); await gorselleriEkle(dosyalar); }
    const once = new Set(sonucGorselleri());
    ilerleme('gonder', 'Gönderiliyor…');
    await gonder();
    sohbetiBildir(5000);
    ilerleme('ciziyor', 'Gemini görseli çiziyor…');
    await teslimEt(await sonucBekle(once));
  }

  async function basla(gelen) {
    if (!gelen || (is && is.id === gelen.id)) return;
    is = gelen; iptal = false;
    try {
      await calistir();
    } catch (e) {
      const kod = (e && e.kod) || 'hata';
      if (kod === 'yonlendi') return; // adlı sohbete geçildi; yeni sayfadaki betik işi sürdürür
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
      const yeni = sonucGorselleri({ sorgudanSonra: true }).filter((i) => !once.has(i));
      if (yeni.length && !uretiyor()) {
        try { await teslimEt(yeni[yeni.length - 1]); } catch (e) { /* kullanıcı sekmede görür */ }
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
