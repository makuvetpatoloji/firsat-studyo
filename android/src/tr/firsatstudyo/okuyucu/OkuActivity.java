package tr.firsatstudyo.okuyucu;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.text.TextUtils;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fırsat Okuyucu: mağaza uygulamasından paylaşılan (kısa) linki telefonda, gerçek tarayıcı motoruyla açar;
 * ürün adını, fiyatı ve fotoğrafı okuyup Fırsat Stüdyosu'nu (#oku=…) bu bilgilerle açar.
 */
public class OkuActivity extends Activity {
    static final String APP_URL = "https://makuvetpatoloji.github.io/firsat-studyo/";
    static final String OKUYUCU_URL = APP_URL + "okuyucu.js";
    static final Pattern URL_RE = Pattern.compile("https?://[^\\s<>\"'“”]+");
    static final Pattern URUN_RE = Pattern.compile(
            "hepsiburada\\.com/[^?#]*-pm?-[a-z0-9]{6,}|amazon\\.[a-z.]+/(?:[^?#]*/)?(?:dp|gp/product)/[a-z0-9]{10}|n11\\.com/urun/"
            + "|incehesap\\.com/[^?#]*-fiyati-\\d+|(gaming\\.gen\\.tr|pckolik\\.com|trendyol\\.com)/[^?#]*[a-z0-9]+-[a-z0-9]+-[a-z0-9]+",
            Pattern.CASE_INSENSITIVE);
    static final int INK = 0xFF0C1726, INK2 = 0xFF142235, PAPER = 0xFFF4F7FB, MUTE = 0xFF9AA8BC, TAG = 0xFFFFC629;
    static final long ZAMAN = 16000, MASAUSTU_SONRA = 7000;

    final Handler h = new Handler(Looper.getMainLooper());
    WebView web;
    FrameLayout kokGorunum;
    TextView durum;
    String link, paylasim = "", mobilUA, masaustuUA;
    volatile String okuyucuJs;
    JSONObject enIyi;
    long t0;
    boolean bitti, masaustu;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(INK);
        getWindow().setNavigationBarColor(INK);
        okuyucuJs = varlik("okuyucu.js");
        Intent i = getIntent();
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            String konu = i.getStringExtra(Intent.EXTRA_SUBJECT), metin = i.getStringExtra(Intent.EXTRA_TEXT);
            paylasim = ((konu != null ? konu + " " : "") + (metin != null ? metin : "")).trim();
            link = ilkLink(paylasim);
            if (link == null) {
                Toast.makeText(this, "Paylaşılan metinde link yok.", Toast.LENGTH_LONG).show();
                finish();
                return;
            }
            basla();
        } else {
            bilgiEkrani();
        }
    }

    // ---------- Okuma
    void basla() {
        t0 = System.currentTimeMillis();
        okumaEkrani();
        new Thread(new Runnable() { public void run() { uzaktanOkuyucu(); } }).start();
        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadsImagesAutomatically(false);
        ws.setBlockNetworkImage(true);
        ws.setMediaPlaybackRequiresUserGesture(true);
        String varsayilan = ws.getUserAgentString();
        mobilUA = varsayilan.replace("; wv", "").replaceAll(" Version/\\d+(\\.\\d+)*", "");
        Matcher cv = Pattern.compile("Chrome/[\\d.]+").matcher(varsayilan);
        masaustuUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                + (cv.find() ? cv.group() : "Chrome/131.0.0.0") + " Safari/537.36";
        ws.setUserAgentString(mobilUA);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("intent:")) {
                    String yedek = yedekAdres(url);
                    if (yedek != null) v.loadUrl(yedek);
                    return true;
                }
                if (url.startsWith("http://") || url.startsWith("https://")) return false;
                return true; // uygulama şemaları (hepsiburada://, market://): yok say
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                planla(500);
            }
        });
        kokGorunum.addView(web, 0,
                new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(link);
        planla(2500);
        h.postDelayed(new Runnable() { public void run() { masaustuDene(); } }, MASAUSTU_SONRA);
        h.postDelayed(new Runnable() { public void run() { bitir(); } }, ZAMAN);
    }

    final Runnable oku = new Runnable() {
        public void run() {
            if (bitti || web == null) return;
            String js = "(function(){try{" + okuyucuJs + "\n;return JSON.stringify(firsatOku(document,location.href));}catch(e){return JSON.stringify({hata:String(e)});}})()";
            web.evaluateJavascript(js, new ValueCallback<String>() {
                public void onReceiveValue(String deger) { sonuc(deger); }
            });
        }
    };

    void planla(long ms) {
        h.removeCallbacks(oku);
        h.postDelayed(oku, ms);
    }

    void sonuc(String deger) {
        if (bitti) return;
        try {
            JSONObject o = new JSONObject(new JSONArray("[" + deger + "]").getString(0));
            boolean iyi = o.optBoolean("urun") && o.optString("title").length() > 0 && !o.optBoolean("blocked");
            if (iyi || enIyi == null || !enIyi.optBoolean("urun")) enIyi = o;
            long gecen = System.currentTimeMillis() - t0;
            if (iyi && (o.optString("price").length() > 0 || gecen > 7000)) { bitir(); return; }
            durum.setText(iyi ? "Fiyat bekleniyor…" : "Ürün sayfası açılıyor…");
        } catch (Exception e) {
            // sayfa henüz hazır değil
        }
        planla(900);
    }

    // Mobil kimlik uygulamaya yönlendiriyorsa linki bir de masaüstü tarayıcı gibi aç
    void masaustuDene() {
        if (bitti || masaustu || web == null) return;
        if (enIyi != null && enIyi.optBoolean("urun")) return;
        String simdiki = web.getUrl();
        if (simdiki != null && URUN_RE.matcher(simdiki).find()) return;
        masaustu = true;
        durum.setText("Masaüstü sayfası deneniyor…");
        web.getSettings().setUserAgentString(masaustuUA);
        web.loadUrl(link);
    }

    void bitir() {
        if (bitti) return;
        bitti = true;
        h.removeCallbacksAndMessages(null);
        final String sonAdres = web != null && web.getUrl() != null ? web.getUrl() : link;
        if (web != null) web.stopLoading();
        durum.setText("Fotoğraf alınıyor…");
        final JSONObject o = enIyi;
        new Thread(new Runnable() {
            public void run() {
                final JSONObject yuk = new JSONObject();
                try {
                    yuk.put("v", 1);
                    yuk.put("link", link);
                    yuk.put("paylasim", paylasim);
                    yuk.put("son", o != null && o.optString("url").length() > 0 ? o.optString("url") : sonAdres);
                    yuk.put("sure", System.currentTimeMillis() - t0);
                    boolean iyi = o != null && o.optBoolean("urun") && o.optString("title").length() > 0 && !o.optBoolean("blocked");
                    if (iyi) {
                        yuk.put("ad", o.optString("title"));
                        yuk.put("fiyat", o.optString("price"));
                        yuk.put("eski", o.optString("old"));
                        yuk.put("para", o.optString("currency"));
                        yuk.put("durum", 200);
                        String g = gorsel(o.optString("image"), sonAdres);
                        if (g != null) yuk.put("gorsel", g);
                    } else {
                        yuk.put("engel", o != null && o.optBoolean("blocked"));
                        yuk.put("hata", o == null ? "sayfa açılmadı" : o.optBoolean("blocked") ? "mağaza engelledi" : "ürün bulunamadı");
                    }
                } catch (Exception e) {
                    // eksik yükle de aç
                }
                h.post(new Runnable() { public void run() { uygulamayiAc(yuk); } });
            }
        }).start();
    }

    void uygulamayiAc(JSONObject yuk) {
        String b64 = Base64.encodeToString(yuk.toString().getBytes(StandardCharsets.UTF_8), Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        Intent v = new Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL + "#oku=" + b64));
        v.addCategory(Intent.CATEGORY_BROWSABLE);
        v.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String paket = hedefPaket(v);
        if (paket != null) v.setPackage(paket);
        try {
            startActivity(v);
        } catch (Exception e) {
            v.setPackage(null);
            try { startActivity(v); } catch (Exception e2) { Toast.makeText(this, "Fırsat Stüdyosu açılamadı.", Toast.LENGTH_LONG).show(); }
        }
        if (web != null) { web.destroy(); web = null; }
        finish();
    }

    // Yüklü Fırsat Stüdyosu (Chrome'un kurduğu WebAPK) varsa doğrudan onu aç; yoksa Chrome
    String hedefPaket(Intent v) {
        PackageManager pm = getPackageManager();
        List<ResolveInfo> l = pm.queryIntentActivities(v, 0);
        String chrome = null;
        for (ResolveInfo r : l) {
            String p = r.activityInfo.packageName;
            if (p.startsWith("org.chromium.webapk")) return p;
            if (p.equals("com.android.chrome")) chrome = p;
        }
        return chrome;
    }

    // ---------- Yardımcılar
    String gorsel(String adres, String referer) {
        if (adres == null || !adres.startsWith("http")) return null;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(adres).openConnection();
            c.setConnectTimeout(6000);
            c.setReadTimeout(8000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", masaustu ? masaustuUA : mobilUA);
            c.setRequestProperty("Accept", "image/webp,image/jpeg,image/png,image/*;q=0.8");
            if (referer != null) c.setRequestProperty("Referer", referer);
            if (c.getResponseCode() != 200) return null;
            byte[] veri = oku(c.getInputStream(), 8_000_000);
            BitmapFactory.Options sec = new BitmapFactory.Options();
            sec.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(veri, 0, veri.length, sec);
            int en = Math.max(sec.outWidth, sec.outHeight), ornek = 1;
            while (en / (ornek * 2) >= 800) ornek *= 2;
            sec = new BitmapFactory.Options();
            sec.inSampleSize = ornek;
            Bitmap bm = BitmapFactory.decodeByteArray(veri, 0, veri.length, sec);
            if (bm == null) return null;
            // Fotoğraf linkin içinde taşınıyor: 100 KB altında tut
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            int[] boyut = {800, 640, 480};
            int[] kalite = {80, 65, 50};
            for (int a = 0; a < boyut.length; a++) {
                Bitmap kucuk = bm;
                int buyuk = Math.max(bm.getWidth(), bm.getHeight());
                if (buyuk > boyut[a]) {
                    float k = (float) boyut[a] / buyuk;
                    kucuk = Bitmap.createScaledBitmap(bm, Math.round(bm.getWidth() * k), Math.round(bm.getHeight() * k), true);
                }
                out.reset();
                kucuk.compress(Bitmap.CompressFormat.JPEG, kalite[a], out);
                if (out.size() <= 100_000) break;
            }
            if (out.size() > 140_000) return null;
            return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }

    void uzaktanOkuyucu() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(OKUYUCU_URL).openConnection();
            c.setConnectTimeout(2500);
            c.setReadTimeout(2500);
            if (c.getResponseCode() == 200) {
                String s = new String(oku(c.getInputStream(), 500_000), StandardCharsets.UTF_8);
                if (s.contains("function firsatOku")) okuyucuJs = s;
            }
        } catch (Exception e) {
            // gömülü sürüm kullanılır
        }
    }

    static byte[] oku(InputStream in, int sinir) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > sinir) break; }
        in.close();
        return o.toByteArray();
    }

    String varlik(String ad) {
        try { return new String(oku(getAssets().open(ad), 500_000), StandardCharsets.UTF_8); } catch (Exception e) { return "function firsatOku(d,h){return {url:h,title:d.title}}"; }
    }

    static String ilkLink(String s) {
        if (s == null) return null;
        Matcher m = URL_RE.matcher(s);
        return m.find() ? m.group().replaceAll("[).,;!?]+$", "") : null;
    }

    static String yedekAdres(String intentUrl) {
        Matcher m = Pattern.compile("S\\.browser_fallback_url=([^;]+)").matcher(intentUrl);
        if (!m.find()) return null;
        try { return URLDecoder.decode(m.group(1), "UTF-8"); } catch (Exception e) { return null; }
    }

    int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    // ---------- Ekranlar
    LinearLayout kart(FrameLayout kok) {
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.VERTICAL);
        k.setGravity(Gravity.CENTER_HORIZONTAL);
        k.setPadding(dp(28), dp(28), dp(28), dp(28));
        k.setBackgroundColor(INK);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        kok.addView(k, lp);
        k.setGravity(Gravity.CENTER);
        return k;
    }

    FrameLayout kok() {
        FrameLayout kok = new FrameLayout(this);
        kokGorunum = kok;
        kok.setBackgroundColor(INK);
        setContentView(kok);
        return kok;
    }

    TextView yazi(LinearLayout k, String s, float sp, int renk, boolean kalin) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(renk);
        t.setGravity(Gravity.CENTER);
        if (kalin) t.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(10);
        k.addView(t, lp);
        return t;
    }

    Button dugme(LinearLayout k, String s, boolean ana, View.OnClickListener tik) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(ana ? INK : PAPER);
        b.setBackgroundTintList(ColorStateList.valueOf(ana ? TAG : INK2));
        b.setOnClickListener(tik);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        lp.topMargin = dp(14);
        k.addView(b, lp);
        return b;
    }

    void okumaEkrani() {
        FrameLayout kok = kok();
        LinearLayout k = kart(kok);
        yazi(k, "Fırsat Okuyucu", 22, PAPER, true);
        ProgressBar pb = new ProgressBar(this);
        pb.setIndeterminateTintList(ColorStateList.valueOf(TAG));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(56), dp(56));
        lp.topMargin = dp(22);
        k.addView(pb, lp);
        durum = yazi(k, "Ürün okunuyor…", 17, PAPER, false);
        TextView l = yazi(k, link, 13, MUTE, false);
        l.setSingleLine(true);
        l.setEllipsize(TextUtils.TruncateAt.MIDDLE);
        dugme(k, "Beklemeden aç", false, new View.OnClickListener() {
            public void onClick(View v) {
                bitti = true;
                h.removeCallbacksAndMessages(null);
                JSONObject yuk = new JSONObject();
                try { yuk.put("v", 1); yuk.put("link", link); yuk.put("paylasim", paylasim); } catch (Exception e) { /* yok */ }
                uygulamayiAc(yuk);
            }
        });
    }

    void bilgiEkrani() {
        FrameLayout kok = kok();
        LinearLayout k = kart(kok);
        yazi(k, "Fırsat Okuyucu", 24, PAPER, true);
        yazi(k, "Mağaza uygulamasında ürünü aç → Paylaş → Fırsat Okuyucu.\nÜrünün adı, fiyatı ve fotoğrafı Fırsat Stüdyosu'na gelir.", 16, MUTE, false);
        final EditText giris = new EditText(this);
        giris.setHint("Ya da linki buraya yapıştır");
        giris.setHintTextColor(MUTE);
        giris.setTextColor(PAPER);
        giris.setSingleLine(true);
        giris.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        giris.setBackgroundTintList(ColorStateList.valueOf(TAG));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(24);
        k.addView(giris, lp);
        dugme(k, "Oku", true, new View.OnClickListener() {
            public void onClick(View v) {
                String s = giris.getText().toString();
                link = ilkLink(s);
                if (link == null) { Toast.makeText(OkuActivity.this, "Geçerli bir link yapıştır.", Toast.LENGTH_SHORT).show(); return; }
                paylasim = s.trim();
                basla();
            }
        });
        dugme(k, "Fırsat Stüdyosu'nu aç", false, new View.OnClickListener() {
            public void onClick(View v) {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL));
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                String p = hedefPaket(i);
                if (p != null) i.setPackage(p);
                try { startActivity(i); } catch (Exception e) { i.setPackage(null); startActivity(i); }
            }
        });
        yazi(k, "Sürüm 1.0", 12, MUTE, false);
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
