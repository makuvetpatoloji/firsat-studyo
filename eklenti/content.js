// Fırsat Stüdyosu sayfasıyla eklenti arasında köprü: yalnızca uygulamanın kendi sayfasında çalışır
(() => {
  const SURUM = chrome.runtime.getManifest().version;
  document.documentElement.dataset.firsatOkuyucu = SURUM;
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (ev.source !== window || !d || d.kaynak !== 'firsat-studyo' || !d.id) return;
    chrome.runtime.sendMessage({ type: d.type, url: d.url, veri: d.veri }, (cevap) => {
      const hata = chrome.runtime.lastError ? chrome.runtime.lastError.message : cevap && cevap.hata;
      window.postMessage({ kaynak: 'firsat-eklenti', id: d.id, sonuc: cevap && cevap.sonuc, hata: hata || null }, location.origin);
    });
  });
})();
