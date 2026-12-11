# Google Play'e çıkış — hazırlık paketi

Bu klasörde mağaza için gereken her şey hazır. Hesap açma, ödeme ve imzalama anahtarı **Kemal'de** kalır; anahtar dosyalarını kimseyle paylaşma (bana da gönderme).

## 1. Hazır olanlar

| Dosya | Play Console'da yeri | Ölçü |
|---|---|---|
| `icon-512.png` | Uygulama simgesi | 512×512 |
| `feature-graphic-tr.png` / `-en.png` | Öne çıkan grafik | 1024×500 |
| `screenshots/tr-1…5.png` / `en-1…5.png` | Telefon ekran görüntüleri | 1080×1920 |
| Gizlilik politikası | Gizlilik politikası URL'si | https://kmlbil.github.io/pi-puzzle-party/privacy.html |

## 2. Mağaza metinleri

**Uygulama adı (en çok 30):** `Pi Puzzle Party`

### Türkçe

**Kısa açıklama (en çok 80):**
> π karakterleriyle eşleştir-3: 112 seviye, günlük bulmaca, turnuva ve rozetler

**Tam açıklama:**
> Pi Puzzle Party, 10 sevimli π karakterinin her birinin kendine özgü süper gücü olan bir eşleştir-3 bulmaca oyunu.
>
> 🧩 **112 seviye, 16 durak** — π Vadisi'nden Yokluk Kapısı'na kadar aşağıdan yukarı tırman. Puan, toplama ve buz kırma görevleri, kilitli taşlar, kayalar ve her durağın sonunda bir BOSS seni bekliyor.
>
> ✨ **10 karakter, 10 güç** — 4'lü eşleştir, karakterin özel taşını yarat. Çapraz patlama, renk şenliği, ışın, aşk dalgası… İki özel taşı birleştir, kombo patlat. 5'li eşleşme gökkuşağı π yaratır.
>
> ⬆️ **Güçlerini yükselt** — topladığın yıldızlarla karakterlerini güçlendir.
>
> 📅 **Günün bulmacası** — her gün herkes aynı tahtayla oynar. Birincinin oyununu adım adım izle.
>
> 🏁 **Haftalık turnuva** — herkes aynı 7 tahtada yarışır, pazartesi yeniden başlar.
>
> 👥 **Arkadaş grupları** — ailen ve arkadaşlarınla kendi sıralamanızı kurun, davet linkiyle katılın.
>
> 🎖 **π rozetleri** — π İsabeti, 31'lik Patlama, 14 Gün Seri ve daha fazlası.
>
> 🔒 Hesap, e-posta ya da konum istemez. Reklam yok. Çevrimiçi sıralama isteğe bağlıdır; verilerini istediğin an silebilirsin.
>
> Türkçe ve İngilizce.

### English

**Short description (max 80):**
> Match-3 with π characters: 112 levels, daily puzzle, weekly tournament, badges

**Full description:**
> Pi Puzzle Party is a match-3 puzzle game starring 10 cute π characters, each with its own superpower.
>
> 🧩 **112 levels, 16 stops** — climb from π Valley up to the Gate of Nothingness. Score, collect and ice-breaking goals, locked tiles, rocks and a BOSS at the end of every stop.
>
> ✨ **10 characters, 10 powers** — match 4 to create a character's special tile: cross blast, color party, beam, love wave… Swap two specials together for a combo. Match 5 for a rainbow π.
>
> ⬆️ **Upgrade your powers** — spend the stars you earn to make your characters stronger.
>
> 📅 **Daily puzzle** — everyone plays the same board each day. Watch the leader's game move by move.
>
> 🏁 **Weekly tournament** — everyone competes on the same 7 boards; it resets every Monday.
>
> 👥 **Friend groups** — start your own ranking with family and friends and invite them with a link.
>
> 🎖 **π badges** — π Bullseye, 31 Blast, 14-Day Streak and more.
>
> 🔒 No account, email or location needed. No ads. The online ranking is optional and you can delete your data any time.
>
> Available in English and Turkish.

**Kategori:** Oyun → Bulmaca · **Etiketler:** Bulmaca, Eşleştir-3, Gündelik

## 3. Adım adım

1. **Geliştirici hesabı** — https://play.google.com/console → kişisel hesap, tek seferlik 25 dolar, kimlik doğrulama.
   ⚠️ 13 Kasım 2023'ten sonra açılan **kişisel** hesaplarda, uygulama herkese açılmadan önce **en az 12 test kullanıcısıyla 14 gün kesintisiz kapalı test** zorunlu. Test kullanıcılarını (aile, arkadaşlar; Gmail adresleri) şimdiden topla.
2. **Paketi oluştur** — https://www.pwabuilder.com → adres: `https://kmlbil.github.io/pi-puzzle-party/` → *Package for stores* → **Android**.
   - Package ID: `com.pipuzzleparty` (2025 tasarımındaki ad; sonradan **değiştirilemez**)
   - App name: `Pi Puzzle Party`, Launcher name: `Pi Puzzle`
   - Signing key: *Create new* → indirilen zip'te `.aab`, `signing.keystore`, `signing-key-info.txt`, `assetlinks.json` olur.
   - 🔐 `signing.keystore` ve `signing-key-info.txt` dosyalarını **iki ayrı güvenli yere yedekle**. Kaybolursa uygulama bir daha güncellenemez. Kimseye gönderme.
3. **Adres çubuğunu gizleme (Digital Asset Links)** — Android'in uygulamayı "gerçek uygulama" gibi tam ekran açması için `https://kmlbil.github.io/.well-known/assetlinks.json` adresinde bir dosya olmalı. Bu adres sitenin **kök dizini**, yani ayrı bir depo gerekiyor:
   - GitHub'da **`kmlbil.github.io`** adında yeni, herkese açık bir depo aç (README ile).
   - PWABuilder'ın verdiği `assetlinks.json` dosyasının **içeriğini** bana gönder (yalnızca açık parmak izi içerir, gizli değildir). Ben depoya koyar, kök adresi oyuna yönlendiririm.
4. **Play Console'da uygulama oluştur** — Oyun, ücretsiz. *Ana mağaza girişi*ne bu klasördeki metinleri ve görselleri yükle. Türkçe varsayılan dil, İngilizce çeviri olarak eklenir.
5. **Uygulama içeriği bölümü** (önerilen cevaplar, kontrol edip onayla):
   - Gizlilik politikası: `https://kmlbil.github.io/pi-puzzle-party/privacy.html`
   - Reklam: **Hayır** · Uygulama erişimi: **Tüm işlevler kısıtlamasız**
   - Hedef kitle: **13 yaş ve üzeri** önerilir. Çevrimiçi sıralamada takma adlar herkese açık; 13 yaş altını seçmek "Aileler" politikasının ek şartlarını getirir.
   - İçerik derecelendirmesi anketi: şiddet, kumar, kullanıcılar arası sohbet **yok**. Kullanıcı adı paylaşımı **var** (takma ad).
   - Veri güvenliği:
     - Toplanan veriler: *Uygulama etkinliği → Diğer işlemler* (oyun sonuçları), *Cihaz veya diğer kimlikler* (rastgele oyun kimliği), *Kişisel bilgi → Kullanıcı kimlikleri* (takma ad)
     - Hepsi **isteğe bağlı** (yalnızca çevrimiçi sıralamaya katılırsa), amaç: **Uygulama işlevi**
     - Üçüncü taraflarla paylaşım: **Yok** · Aktarımda şifreleme: **Evet** · Silme talebi: **Evet** (uygulama içinde "Çevrimiçi verilerimi sil")
6. **Kapalı test** — *Test → Kapalı test* → `.aab` dosyasını yükle → test kullanıcılarının e-postalarını ekle → yayınla → katılım linkini test kullanıcılarına gönder. 14 gün boyunca en az 12 kişi testte kalmalı.
7. **Play imza parmak izi** — *Test ve yayınla → Uygulama bütünlüğü → Uygulama imzalama*'daki **SHA-256** değerini de bana gönder; assetlinks dosyasına eklerim. Bu yapılmazsa Play'den indirilen uygulamada adres çubuğu görünür.
8. **Üretime başvuru** — 14 gün dolunca Play Console'daki soruları (test nasıl geçti, ne düzeltildi) yanıtla ve üretim erişimi iste.

## 4. Görselleri yeniden üretmek

```bash
node tools/build.js && python3 -m http.server 8765 &
python3 tools/store_assets.py
```
