// İndirilen sayfayı ayrıştırıp okuyucuyu çalıştırır (arka plan çalışanında DOM yok)
chrome.runtime.onMessage.addListener((m, sender, send) => {
  if (!m || m.hedef !== 'offscreen') return;
  try {
    const doc = new DOMParser().parseFromString(m.html, 'text/html');
    send({ sonuc: firsatOku(doc, m.url) });
  } catch (e) {
    send({ hata: String((e && e.message) || e) });
  }
});
