# Tekno Yaşam — Fırsat Stüdyosu

Ürün linki ve fiyattan, WhatsApp ve Instagram'a hazır fırsat paylaşımı (görsel + metin) hazırlar. Android'de ve PC'de tek dokunuşla kurulur (PWA). Görselleri kullanıcının kendi Gemini hesabı (ücretsiz ya da Plus) ya da isteğe bağlı olarak Gemini API çizer.

## 1. Yayına alma (bir kez)

Uygulama düz dosyalardan oluşur; HTTPS bir adreste yayında olması yeterli.

- **GitHub Pages:** Repoda Settings → Pages → "Deploy from a branch" → `main` / `(root)` → Save. Adres: `https://KULLANICI.github.io/firsat-studyo/`. Repoya her yüklemede site kendiliğinden güncellenir.
- Adreste kullanıcı adının görünmesini istemezsen repoyu ücretsiz bir GitHub organizasyonuna taşı (Settings → Transfer); adres organizasyonun adıyla oluşur.

Adresi arkadaşına gönder. Arkadaşın kurduktan sonra adresi değiştirme: farklı adres yeni bir uygulama sayılır, ayarların yeniden yapılması gerekir.

## 2. Kurulum (tek tık)

- **Android (Chrome):** Adresi aç → üstteki "Uygulamayı yükle" → Yükle. Uygulama ana ekrana ve paylaşım menüsüne "Fırsat Stüdyo" adıyla eklenir.
- **PC (Chrome veya Edge):** Adresi aç → "Uygulamayı yükle" (ya da adres çubuğundaki yükle simgesi). Başlat menüsünden ayrı pencerede açılır.

## 3. İlk ayarlar (bir kez)

- **Görseldeki kişi:** Kişiyi Gemini oluşturur; her paylaşımda görünüşü (saç, yaş, gözlük vb.) değişir. Ayarlar'dan erkek, kadın ya da karışık seçebilirsin. Hep aynı kişi görünsün istersen beğendiğin bir görseldeki kişiyi "Sabit kişi" olarak ekle.
- **Ayarlar → Mağazalar:** İstersen logoları ekle (rozetlerde yazı yerine logo çıkar), Amazon ortaklık etiketini (tag) yaz, diğer mağazalar için destekli link işaretlerini tanımla.
- **Gemini API anahtarı (isteğe bağlı, ücretsiz):** aistudio.google.com/apikey → anahtar oluştur → Ayarlar → Bağlan. Linkten otomatik doldurma, ekran görüntüsünden doldurma, yorum önerisi ve başlık kısaltma bununla çalışır; ücretsiz katman yeterli. Hız için birkaç Gemini modeli aynı anda sorulur, ilk doğru yanıt kullanılır; en geç 14 saniyede biter.
- **Diğer cihaz:** Ayarlar → Dışa aktar ile yedek dosyasını al, telefonda ya da PC'de İçe aktar.

## 4. Telefonda günlük kullanım

1. Mağaza uygulamasında ürünü aç → **Paylaş → Fırsat Stüdyo**. Hepsiburada Link Gelir ve n11 Influencer linkleri böylece doğrudan gelir; uygulama linkin destekli olup olmadığını gösterir. (Ya da linki kopyalayıp "Yapıştır".)
2. Ürün adı linkten anında gelir. API anahtarı ekliyse Gemini arka planda fiyat, eski fiyat, taksit ve başlıkları birkaç saniyede tamamlar; beklemeden devam edebilirsin. Güncel fiyatı kontrol et; istersen piyasa/toplama fiyatını ve ek satırları gir.
3. **Gemini'de oluştur** → paylaşım menüsünde Gemini'yi seç → gönder. İstem panoya da kopyalanır; Gemini metni almazsa yapıştır.
4. Gemini görseli çizince görsele dokun → **Paylaş → Fırsat Stüdyo**. Ürün adı, fiyat, taksit ve mağaza rozetleri otomatik basılır.
5. **WhatsApp'ta paylaş** → kanalını seç. Instagram için "Instagram'da paylaş" (açıklama panoya kopyalanır).

## 5. PC'de günlük kullanım

Bilgisayarda düzenleme ekranı tek sayfadır: Ürün, Fiyat, Ek satırlar ve Görsel yan yana pencerelerdir, önizleme sağda hep görünür. Her pencere kendi içinde aşağı kayar. Ekrana sığmayan pencere kenarda yarım görünür; kenardaki okla, Shift+fare tekerleğiyle, dokunmatik yüzeyde iki parmakla ya da görünen kısmına tıklayarak içeri kayar. Telefonda bölümler eskisi gibi alt altadır.

1. Linki yapıştır (sayfanın herhangi bir yerinde Ctrl+V de çalışır). Ad anında gelir, ayrıntılar arka planda dolar; fiyatları kontrol et.
2. **Gemini'de oluştur:** istem kopyalanır ve gemini.google.com açılır. İstemi yapıştır, "Referansları indir" ile inen ürün fotoğraflarını ekle, gönder.
3. Çıkan görsele sağ tık → **Resmi kopyala** → uygulamada **Ctrl+V** (ya da görseli önizlemeye sürükle).
4. **Görseli kopyala** → WhatsApp Web'de Ctrl+V, ardından **Metni kopyala** → yapıştır.

Kısayol: Ctrl+Enter ana düğmeye basar.

## Kanal logosu

Tekno Yaşam logosu (`logolar/tekno-yasam.webp`, kanal profil resminden daire biçiminde kırpıldı) her paylaşım görselinde fiyat satırının sağ ucunda durur: Kare, 4:5 ve Hikaye boyutlarında, üç alt bant temasında da. Fiyat ve yanındaki taksit etiketi logoya değmesin diye fiyat satırında sağda yer ayrılır (sığmazsa etiket kendi satırına iner). "Gemini yazsın" kipinde Gemini'ye sağ alt köşeyi boş bırakması söylenir, logo oraya uygulama tarafından konur; logoyu Gemini'ye çizdirmiyoruz çünkü harfleri (YAŞAM) bozabiliyor.

- Ayarlar → Görsel → Görünüm → Kanal logosu: "Logoyu değiştir" (kanal logosu değişirse yenisi yüklenir), "Kaldır" (geri alınabilir). Kare ya da yuvarlak logolar daire içinde, yatay logolar koyu bir kutuda gösterilir. En az 500×500 piksel önerilir; uygulamayla gelen logo 120 piksellik profil resminden olduğu için büyük hali yüklenirse daha keskin olur.
- Tek bir gönderide istenmezse: Görsel → Görsel üstü etiketler → "Kanal logosu (Tekno Yaşam)".
- Yedek dosyasına logo da girer.

## Fiyat doğruluğu

Okuyucu (Chrome eklentisi 1.4.1, Android okuyucu sitedeki okuyucu.js'i her açılışta yeniden alır) ve Apps Script çözücüsü (sürüm 4) fiyatları yalnızca ürünün kendi fiyat kutusundan okur: Amazon'da `corePriceDisplay_desktop_feature_div` / `corePrice_feature_div` / `apex_desktop` içindeki ödenecek fiyat ve üstü çizili (liste/önerilen) fiyat; Hepsiburada ve n11'de eski fiyat güncel fiyatın kendi kutusunda aranır, başka bir ürünün fiyatını da içeren büyük kutuya çıkılmaz. Sayfadaki öneri, karşılaştırma tablosu ve "birlikte alınanlar" ürünlerinin fiyatları alınmaz (eskiden Amazon'da karşılaştırma tablosundaki başka bir kartın üstü çizili fiyatı eski fiyat sanılabiliyordu). Yapılandırılmış veride `ListPrice` türündeki fiyat eski fiyat sayılır, güncel fiyat sayılmaz.

Uygulama da her kaynaktan (okuyucu, çözücü, Gemini ile linkten ya da ekran görüntüsünden doldurma) gelen eski fiyatı denetler: güncel fiyat yoksa, eski fiyat güncelden düşükse ya da indirim %50'yi aşıyorsa yazmaz ve notta ne okunduğunu ve neden eklenmediğini söyler ("Sayfada eski fiyat olarak 254.900 TL okundu ama bu %76 indirim demek…"). Doğruysa kullanıcı elle yazar.

## Kısa link okuyucu: Android uygulaması ve Chrome eklentisi

Hepsiburada gibi mağazalar sunucudan gelen okumaları engelliyor. Okuyucu linki senin cihazında, gerçek bir tarayıcı gibi açar; ad, fiyat, eski fiyat ve ürün fotoğrafı gelir. İkisi de Ayarlar → Kısa link okuyucu bölümünden indirilir.

**Android (Fırsat Okuyucu, `indir/firsat-okuyucu.apk`)**
1. APK'yı indir, aç; "bilinmeyen uygulamalar" izni sorarsa Chrome'a izin ver → Yükle. Play Koruma uyarı verirse "Yine de yükle".
2. Mağaza uygulamasında ürünü aç → Paylaş → **Fırsat Okuyucu**.
3. Birkaç saniye içinde Fırsat Stüdyosu ad, fiyat ve fotoğrafla açılır (destekli link olduğu gibi kalır).

**PC (Chrome eklentisi, `indir/firsat-eklenti.zip`)**
1. Zip'i bir klasöre çıkar.
2. `chrome://extensions` → Geliştirici modu → Paketlenmemiş öğe yükle → klasörü seç.
3. Fırsat Stüdyosu'nu yenile; link yapıştırınca ürün kendiliğinden okunur. Sayfa korumalıysa eklenti linki birkaç saniyeliğine arka plandaki bir sekmede açıp kapatır.

**WhatsApp Web (eklenti 1.1.0 ve üstü).** Bilgisayarda *WhatsApp'ta paylaş*, gönderiyi eklentiye verir: eklenti WhatsApp Web sekmesini öne getirir (yoksa açar), `wa.js` görseli ve metni açık sohbete yerleştirir. Hiçbir zaman kendiliğinden göndermez. Bir kez yerleştirilen sohbetin adı hatırlanır; sonraki gönderiler o sohbet açıkken kendiliğinden yerleşir, başka sohbet açıksa düğmeyle sorar. Görsel önce yapıştırma, olmazsa sürükle-bırak, o da olmazsa ek (+) düğmesindeki dosya seçiciyle eklenir; metin yerleşmezse panoda bekler. Ayarlardan paylaşım menüsüne (WhatsApp masaüstü uygulaması) geri dönülebilir.

Eklentiyi güncellemek: yeni zip'i eski klasörün üstüne çıkar, `chrome://extensions`'ta eklentinin yenile (↻) düğmesine bas.

**Gemini görseli arka planda (eklenti 1.2.0 ve üstü).** Bilgisayarda *Görsel oluştur*, Gemini API yerine kullanıcının Chrome'da açık olan kendi Gemini hesabını kullanır; ek ücret yok. Ücretsiz hesapta da çalışır, yalnızca Gemini'nin günlük görsel sınırı daha düşüktür (Plus'ta iki katı); sınır dolunca Gemini'nin uyarısı uygulamada gösterilir. Eklenti `gemini.google.com/app`'i etkin olmayan yeni bir sekmede açar; `gemini.js` "Görsel oluştur" aracını seçer, istemi yazar, referans görselleri yapıştırır, gönderir ve yanıttaki görseli bulur. Görsel tam boyutta (`=s0`) indirilip uygulamaya iletilir, sekme kapanır. İş sekmeye bağlı saklandığı için arka plan çalışanı uyusa da sürer; uygulama bu arada yenilenirse sonuç eklentide bekler ve açılışta alınır. Gemini görsel yerine yazıyla cevap verirse, giriş yapılmamışsa ya da sayfa değiştiği için bir adım takılırsa sekme öne gelir ve kullanıcı orada tamamlayabilir; görsel çıkınca yine kendiliğinden uygulamaya gider. Hata bildiriminde "Teşhisi kopyala" sayfanın o anki durumunu verir. Telefonda Gemini uygulamasına üçüncü taraf erişimi olmadığından eski akış (Paylaş) sürer. Ayarlar > Görsel üretimi > "Bilgisayarda Gemini görseli" ile kapatılabilir. **Eklenti 1.3.0:** Gemini'nin Aralık 2026 görünümüne uyar (araçlar artık yazı kutusunun solundaki "+" menüsünde; "Görüntü oluştur" oradan seçilir). Yazı kutusu sayfa açılırken ya da araç seçilince yeniden çizildiğinde istem eski kutuya değil yenisine yazılır. Görseller hep aynı Gemini sohbetine yazılır: ilk işin sohbet adresi eklentide saklanır, sonraki işler o sohbeti açar ve isteme "yalnızca bu mesaja bak" önekini ekler; sonuç olarak yalnızca son mesajdan sonra gelen görsel alınır. O sohbet silinirse ilk işte yenisi açılıp saklanır. Bir iş takılıp sekmesi açık kalmışken yeni istek gelirse eski sekme kapanır; aynı anda iki iş çalışırsa ikincisi ayrı sohbette yürür. **1.3.1:** Gemini arka sekmede gönderimi bekletirse (Chrome arka sekmeyi çizmez) sekme öne alınır, bekleyen gönderim giderse ikinci kez basılmaz; iş bitince uygulama yeniden öne gelir. Gemini yapay gönderimi hiç kabul etmezse istem ve görseller hazır bekler, kullanıcı Gönder'e basınca görsel yine uygulamaya gelir. **1.3.2:** Gemini'nin yeni görünümü çizdiği görseli googleusercontent adresiyle değil sayfaya indirip blob: adresiyle gösteriyor; eklenti artık yanıt kutusundaki blob:/data: görsellerini de alır (sayfada indirir), küçük simgeleri almaz. Yanıt bitip yazı da görsel de görünmezse (görsel kartı arka sekmede çizilmemiş olabilir) sekme öne alınır ve 40 sn daha beklenir. Yeni görünümde seçili araç yazı kutusunun yanında "Resimler" diye durur; seçiliyse menüye dokunulmaz. Teşhiste son yanıttaki görsellerin türü ve boyutu da var. **1.4.0 (uygulama 1.10.0):** Bütün görseller Gemini'de "Tekno Yaşam Ürün Görselleri" adlı tek sohbette oluşur. İlk görselde sohbet açılır ve görsel geldikten sonra sekme kapanmadan sohbetin adı verilir (sohbet işlemleri menüsü → Yeniden adlandır; Sil, Paylaş gibi öğelere dokunulmaz, ad bulunamazsa sonraki işte yeniden denenir). Sohbetin adresi hem eklentide hem uygulamanın ayarlarında saklanır: eklenti yeniden kurulsa (kimliği değişse) de uygulama aynı sohbeti söyler. İkisi de unutulursa eklenti sohbeti Gemini'nin kenar listesinde adıyla arar. Ayarlar → Görsel'de sohbeti açma ve "Yeni sohbete geç" düğmeleri var; yeni sohbete geçince eski sohbet adıyla aranmaz.

Sayfadan bilgi okuyan kod `okuyucu.js` (eklenti ve uygulama ortak kullanır; uygulama en güncelini siteden alır). APK, `android/build.sh` ile Gradle olmadan derlenir (Ubuntu: aapt, dx, zipalign, apksigner, android-sdk-platform-23); güncellemenin eski sürümün üstüne kurulabilmesi için aynı imza anahtarıyla imzalanmalı.

## Link çözücü (kısa linkler için, isteğe bağlı)

amzn.eu, app.hb.biz, sl.n11.com gibi kısa linklerde ürün adı linkte yazmaz. Link çözücü bu linkleri açar ve mağaza sayfasından ürün adını, fiyatı ve ürün fotoğrafını birkaç saniyede okur. Fotoğraf otomatik olarak Gemini'ye giden referanslara eklenir. Tarayıcı başka sitelerin sayfasını kendisi okuyamadığı için bu işi senin Google hesabında ücretsiz çalışan küçük bir Google Apps Script yapar.

Kurulum (bir kez):
1. Ayarlar → Link çözücü → Kurulum → **Kodu kopyala** (tek satır), sonra script.new'i aç.
2. Sayfadaki her şeyi sil, kodu yapıştır, kaydet. Telefonda: koda dokun → klavyenin metin düzenleme aracı → Tümünü seç → sil; boş alana uzun bas → Yapıştır.
3. Dağıt → Yeni dağıtım → Web uygulaması · Yürütme: Ben · Erişimi olanlar: Herkes → Dağıt → izin ver.
4. Çıkan adresi Ayarlar'daki kutuya yapıştır → **Dene**.

Apps Script'teki tek satır, asıl kodu (cozucu.js) bu siteden indirip çalıştırır; bu yüzden çözücü güncellenince Apps Script'te bir şey değiştirmek gerekmez. Eski uzun kodu kullanan biri (uygulama "kod eski" der) bir kez **Kodu kopyala** ile tek satırı alıp eskisinin yerine yapıştırmalı, kaydetmeli; Dağıt → Dağıtımları yönet → kalem → Sürüm: Yeni sürüm → Dağıt. Adres değişmez. "Denenecek link" kutusuna bir link yazıp **Dene**'ye basınca linkin nasıl açıldığı adım adım görünür.

Hepsiburada'nın app.hb.biz kısa linkleri sunucudan açılmıyor (otomatik okumaya 403 veriyor). Bu linklerde en hızlı yol: ürün sayfasının ekran görüntüsünü al → Paylaş → Fırsat Stüdyo. Link zaten gelmişse ad, fiyat, eski fiyat ve taksit ekran görüntüsünden dolar (Gemini API anahtarı gerekir, ücretsiz katman yeter).

Başka cihaza taşımak için **Kurulum linkini kopyala** ve o cihazda aç; çözücü kendiliğinden eklenir. Bazı mağazalar (özellikle Amazon) otomatik okumayı zaman zaman engelleyebilir; o durumda ad linkten ya da Gemini'den gelir.

## 6. Görseller birbirine benzemesin diye

Her yeni paylaşımda uygulama sahneyi (kutuyla poz, eller, sistem vitrini, laptop, masa çekimi, stüdyo), mekânı, ışığı, renkleri, kamera açısını, kişinin görünüşünü, pozu ve kıyafeti değiştirir; son 12 paylaşımda kullanılanları tekrar seçmez. Sahne "Otomatik" iken ürün türüne göre seçilir (hazır sistemde vitrin, laptopta laptop sahnesi gibi). "Başka stil" yeniden karıştırır, "Stili elle seç" ile tek tek değiştirebilirsin. Alt bandın 3 teması var; Ayarlar → Görünüm'den her paylaşımda değişmesini açabilirsin.

## 7. Yazıları kim yazsın?

- **Uygulama yazsın (önerilen):** Gemini yalnızca fotoğrafı çizer; ürün adı, fiyat ve taksit uygulama tarafından hatasız basılır. Fiyatı değiştirince görsel anında güncellenir.
- **Gemini yazsın:** Yazıları da Gemini çizer (şimdiki görsellerin gibi). Harfleri ve rakamları kontrol et.

## 8. Destekli link kolaylıkları

- Mağaza uygulamasından Fırsat Stüdyo'ya paylaşınca link, ürün adı ve mağaza otomatik gelir.
- Link alanının altında "Destekli link görünüyor" ya da "Bu link destekli görünmüyor" uyarısı çıkar; komisyon kaçmaz.
- Amazon: tam ürün linkini yapıştırınca ortaklık etiketin (tag) otomatik eklenir. Kısa link için SiteStripe'ı kullan.
- Diğer mağazalar: Ayarlar → Mağazalar'da "Ortaklık paneli adresi" yazarsan "Ortaklık panelini aç" düğmesi linki panoya kopyalayıp paneli açar. Mağazanın bir link şablonu varsa (ör. `{url}?ref=KOD`) "Link dönüştürme şablonu"na yaz; normal linkler otomatik çevrilir.

## 9. Otomatik mod (isteğe bağlı, ücretli)

Ayarlar → Görsel üretimi → **Gemini API**: Tek tıkla hazırla; bilgiler linkten okunur, görsel çizilir, yazılar basılır. Gemini API'de görsel üretimi ücretsiz katmanda kapalıdır; AI Studio'da faturalandırma açılmalıdır ve görsel başına ücretlendirilir. Model listesi anahtarla otomatik çekilir, en yeni görsel modeli önerilen olarak seçilir.

## Notlar

- Ayarlar, fotoğraflar, API anahtarı ve geçmiş yalnızca o cihazda (tarayıcı veritabanında) saklanır.
- Güncelleme: dosyaları aynı adrese yeniden yükle ve `sw.js` içindeki `VERSION` değerini artır; uygulama "Yeni sürüm hazır" der.
- Yazı tipi: Archivo (SIL Open Font License, `fonts/OFL-Archivo.txt`).
