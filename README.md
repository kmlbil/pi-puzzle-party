<div align="center">

# 🥧 Pi Puzzle Party

**π karakterli, matematik temalı eşleştir-3 (match-3) oyunu**

### [▶️ Hemen Oyna](https://kmlbil.github.io/pi-puzzle-party/)

Kurulum yok, indirme yok: tarayıcıda açılır, telefona uygulama olarak kurulur, internetsiz de oynanır.

<img src="docs/karakterler.png" alt="Pi Puzzle Party karakterleri" width="720">

</div>

---

> 🇬🇧 **English:** π Puzzle Party is a free match-3 puzzle game with 10 π characters, 112 levels across 16 stops, a daily puzzle, a weekly tournament, friend groups and badges. The game is fully available in English: it opens in English when your device language isn't Turkish, and you can switch any time in ⚙️ Settings → 🌐 Language.

## 🌐 Dil / Language

Oyun **Türkçe ve İngilizce**. Cihaz dili Türkçe ise Türkçe, değilse İngilizce açılır; ⚙️ Ayarlar → 🌐 Dil'den değiştirilebilir. Karakter, güç ve durak adları, rozetler, sunucu mesajları ve takma ad önerileri de seçilen dilde gelir.

## 🎮 Nasıl Oynanır

Yan yana iki π karakterinin yerini değiştir (sürükle ya da sırayla dokun), aynı renkten **3 veya daha fazlasını** diz. Patlayan taşların yerine yenileri düşer; zincirleme eşleşmeler çarpanla puan getirir.

| Eşleşme | Sonuç |
|---|---|
| **3'lü** | Taşlar patlar |
| **4'lü** | O karakterin **altın parıltılı özel taşı** doğar. Dokun ya da takas et, gücü patlasın |
| **5'li** | **🌈 Gökkuşağı π** doğar. Bir taşla takas et, o rengin tamamı silinir |
| **İki özel taşı takas et** | ⚡ **Kombo**: iki güç birden, ikisi de **+2 kademe** güçlü |
| **Gökkuşağı + özel taş** | O rengin tüm taşları özel taşa dönüşüp patlar |
| **Gökkuşağı + gökkuşağı** | Tüm tahta temizlenir |

Patlamaya yakalanan özel taşlar da **zincirleme** kendi güçlerini tetikler. Takılırsan **💡 ipucu** düğmesi var; 6 saniye hareketsiz kalırsan oyun da kendiliğinden ipucu verir.

<div align="center">
<table>
<tr>
<td align="center"><img src="docs/harita.png" width="210"><br><sub><b>π Dünyası haritası</b></sub></td>
<td align="center"><img src="docs/oyun.png" width="210"><br><sub><b>Kilitler ve kayalar</b></sub></td>
<td align="center"><img src="docs/oyun-ileri.png" width="210"><br><sub><b>Yokluk Kapısı</b></sub></td>
<td align="center"><img src="docs/guclar.png" width="210"><br><sub><b>Güç yükseltme</b></sub></td>
</tr>
</table>
</div>

## 🎯 Seviye Türleri ve Engeller

| Tür | Görev |
|---|---|
| 🎯 **Puan** | Hamlen bitmeden hedef puana ulaş |
| 🧺 **Topla** | Belirli bir karakterden istenen sayıda topla |
| 🧊 **Buz kır** | Buzlu karelerde taş patlat; çift katlı buz iki vuruş ister |

| Engel | Davranış | İlk görüldüğü yer |
|---|---|---|
| 🔒 **Kilitli taş** | Takas edilemez; eşleşmeye katılınca ya da güçle vurulunca kafesi kırılır | Durak 3 |
| 🪨 **Kaya** | Eşleşmez; yanında eşleşme yapınca ya da güçle vurunca kırılır (çatlak kaya 2 vuruş) | Durak 5 |
| 👑 **BOSS: kaya yağmuru** | Her 4 hamlede bir taş kayaya dönüşür | Her durağın 7. seviyesi |
| 🚪 **Yokluk** | Son durakta her 3 hamlede (son seviyede her 2 hamlede) bir taş yokluğa düşer | Durak 16 |

Her yeni mekanik ilk karşılaşıldığında kısa bir tanıtım kartıyla anlatılır.

## ✨ Karakterler ve Güçleri

Her güç **3 kademeye** yükseltilebilir. Kombolarda güçler +2 kademe çalışır; 4. kademe sadece kombolarda ortaya çıkar.

| | Karakter | Güç | Kademe 1 → 2 → 3 |
|---|---|---|---|
| 🔴 | **Sinirli** | Çapraz Patlama | 3×3 → 4×4 → 5×5 |
| 🔵 | **Mutlu** | Renk Şenliği | 1 renk → 1 renk + 3×3 → 2 renk |
| 🟢 | **Uykulu** | Dinlenme | sütun +1 hamle → +2 hamle → sütun + satır +2 hamle |
| 🟡 | **Şaşkın** | Kaos | dağınık 9 → 13 → 18 taş |
| 🟣 | **Havalı** | Işın | satır + sütun → + 3×3 → 3 satır + 3 sütun |
| 🩷 | **Aşık** | Aşk Dalgası | artı r2 → r3 → r3 + 3×3 |
| 🟠 | **Kararlı** | Çapraz Işın | X → X + 3×3 → kalın X + 3×3 |
| 🩵 | **Dâhi** | Akıllı Süpürme | en kalabalık renk → + 3×3 → ilk 2 renk |
| ⚪ | **Hayalet** | Yok Oluş | elmas r2 +2 hamle → r3 +2 → r3 +3 hamle |
| 🟤 | **Bilge** | Büyük Bilgelik | satır + sütun + 4×4 → + 5×5 → 3 satır + 3 sütun + 5×5 |

**Güç puanı:** kazandığın her yeni yıldız 1 🔷 güç puanıdır. Kademe 2 için 5 puan, kademe 3 için 10 puan harcanır.

Yeni karakterler yolculuk boyunca katılır: **Kararlı** 4., **Dâhi** 8., **Hayalet** 12., **Bilge** 16. durakta. Tahtada aynı anda en fazla 7 karakter olur. Tanıtıldığı durakta yeni karakter her seviyede tahtadadır.

## 🗺️ π Dünyası

**16 durak × 7 seviye = 112 seviye.** Her durağın 7. seviyesi BOSS'tur.

| # | Durak | # | Durak |
|---|---|---|---|
| 1 | π Vadisi 🌱 | 9 | Olasılık Limanı ⚓ |
| 2 | Sayılar Ormanı 🌲 | 10 | Matris Labirenti 🧩 |
| 3 | Kesir Mağaraları 💎 | 11 | Türev Uçurumu 🪂 |
| 4 | Sonsuzluk Çölü ♾️ | 12 | İntegral Nehri 🌊 |
| 5 | Teorem Zirvesi ⛰️ | 13 | Fraktal Ormanı ❄️ |
| 6 | Geometri Adaları 🏝️ | 14 | Kuantum Boşluğu 🌌 |
| 7 | Asal Bataklığı 🐸 | 15 | Kaos Fırtınası 🌀 |
| 8 | Logaritma Vadisi 📉 | 16 | Yokluk Kapısı 🚪 |

## 📅 Günün Bulmacası ve Paylaşım

- **Günün Bulmacası:** her gün herkes **aynı tahtayla** oynar; düşen taşlar bile aynıdır. 25 hamlede en yüksek puanı yap.
- **📤 Paylaş:** seviye ya da günlük sonucunu skor kartı görseli olarak WhatsApp, Telegram vb. uygulamalara gönder.

## 🏁 Haftalık Turnuva

Her hafta herkes **aynı 7 tahtayla** oynar (her tahtada 20 hamle, kolaydan zora). Her tahtadaki en iyi skorun toplanır; tahtaları istediğin kadar tekrar oynayabilirsin. Turnuva **pazartesi 03:00**'te (TR) sıfırlanır, haftanın birincisi 🏆 rozet kazanır.

## 👥 Arkadaş Grupları ve ▶ İzleme

- **Grup kur**, 6 harfli kodu ya da davet linkini paylaş (`…/pi-puzzle-party/?grup=KOD`). Grup sıralaması yalnızca üyelere görünür: seviye, bugünün bulmacası ya da haftalık turnuvaya göre sıralanır. Bir oyuncu en fazla 5 grupta olabilir, bir grupta en fazla 50 kişi bulunur.
- **▶ Birincinin oyununu izle:** günün bulmacasında birinci olanın oyunu, kaydedilen hamle listesinden tahtada adım adım yeniden oynatılır. Motor aynı tohumla her seferinde aynı sonucu ürettiği için izlenen oyun gerçek oyunun birebir aynısıdır.

## 🎖 π Rozetleri

| | Rozet | Nasıl kazanılır |
|---|---|---|
| 🎯 | π İsabeti | Bir oyunu 3·1·4 ile başlayan puanla bitir (3140, 31405 …) |
| 💥 | 31'lik Patlama | Tek hamlede 31 ya da daha çok taş patlat |
| 🔥 | 14 Gün Seri | Günün bulmacasını 14 gün üst üste oyna |
| 🚪 | Yokluk Kapısı | 112. seviyeyi geç |
| 🥇 | Günün Birincisi | Bir günün bulmacasını 1. bitir |
| 🏆 | Haftanın Şampiyonu | Haftalık turnuvayı 1. bitir |

Rozetler sunucunun **tekrar oynayarak doğruladığı** oyunlardan verilir ve sıralamada adın yanında görünür.

## 🏆 Çevrimiçi Sıralama

Haritadaki **🏆 Sıralama** düğmesiyle üç liste görülür:

- **Genel:** en yüksek seviyeye ulaşanlar (eşitlikte yıldız, sonra toplam puan).
- **Günlük:** bugünün bulmacasında en yüksek puanlar. Herkes aynı tahtayla oynar.
- **Hafta / Grup / Rozet:** haftalık turnuva, arkadaş grupların ve rozetlerin.
- **Zor seviyeler:** oyuncuların en çok takıldığı seviyeler ve geçme oranları.

**Hileye karşı:** oyun yalnızca tohum + hamle listesini gönderir. Sunucu aynı oyun motoruyla oyunu baştan **tekrar oynatır**; skor elle değiştirilse bile kabul edilmez.

**Gizlilik:** ilk galibiyette katılmak isteyip istemediğin sorulur; katılmazsan hiçbir veri gönderilmez. Yalnızca seçtiğin **takma ad** ve oyun sonuçları saklanır (e-posta, konum vb. yok). Katılırken boşta olan π temalı takma ad önerileri gösterilir (🎲 ile yenilenir). Takma adlar benzersizdir (büyük/küçük harf, Türkçe harf, boşluk ve _ . - farkı aynı ad sayılır); ad değiştirmek ilerlemeyi etkilemez. Kaba ya da yetkili taklidi yapan takma adlar kabul edilmez; sunucu aşırı sık istekleri sınırlar. Ayarlar'dan listeden gizlenebilir, takma ad değiştirilebilir veya **"Çevrimiçi verilerimi sil"** ile sunucudaki her şey silinebilir. İnternet yokken sonuçlar bekletilir, bağlantı gelince gönderilir.

## ⚖️ Zorluk Nasıl Ayarlandı?

Zorluk tahmine değil, **simülasyona** dayanır. Oyun ve simülasyon aynı motoru (`src/engine.js`) kullanır.

1. Her seviye için istenen **geçme oranı** belirlendi: ilk seviyeler ~%99, kademeli düşüş, her BOSS bir basamak daha zor, Yokluk Kapısı %22'den %8'e, **son seviye %3**.
2. Hedefi bilen bir bot (her hamlede tüm olası hamleleri değerlendiren "iyi oyuncu") her seviyeyi **1.500 kez** oynadı.
3. **Puan seviyelerinde** hedef puan, skor dağılımının ilgili kantilinden hesaplandı. **Topla/buz seviyelerinde** ise hamle sayısı, "hedefe ulaşmak için gereken hamle" dağılımından bulundu. Yıldız eşikleri de aynı yöntemle belirlendi.
4. Sonuç, farklı rastgele tohumlarla **bağımsız olarak doğrulandı**: istenen ile ölçülen geçme oranı arasındaki sapma ortalama **2,0 puan**.

| Durak | İstenen | İyi oyuncu | Gücünü yükseltmeyen iyi oyuncu | Zayıf oyuncu |
|---|---|---|---|---|
| 1 π Vadisi | %90 | %91 | %90 | %52 |
| 5 Teorem Zirvesi | %80 | %81 | %71 | %26 |
| 10 Matris Labirenti | %63 | %63 | %51 | %19 |
| 15 Kaos Fırtınası | %40 | %41 | %9 | %1 |
| 16 Yokluk Kapısı | %13 | %14 | %1 | %0 |

Kalibrasyonda oyuncunun güçlerini durak 5'ten sonra 2. kademeye, durak 11'den sonra 3. kademeye çıkardığı varsayıldı. Güç yükseltmeyen oyuncu için son duraklar çok daha zordur.

### Gerçek oyuncu verisiyle yeniden ayar

Bot kalibrasyonu bir başlangıç noktasıdır. Sunucu, sıralamaya katılan oyuncuların her seviyedeki deneme ve galibiyet sayısını tutar. `tools/real-vs-bot.js` her seviyede gerçek geçme oranını ve %95 Wilson aralığını hesaplar. Tasarım hedefi bu aralığın dışında kalıyorsa (en az 30 deneme) seviyeyi işaretler ve botun hedefini logit ölçeğinde farkı kapatacak kadar kaydırır. Az veride aşırı tepki vermemek için gerçek oran hedefe doğru büzülür. `--apply` işaretli seviyeleri aynı simülasyonla yeniden kalibre edip `levels.json`'a yazar. Sunucu da aynı dosyayla doğruladığı için oyun ve sunucu birlikte güncellenir.

## 📱 Telefona Kurulum

**Yeni telefona taşıma:** eski telefonda ⚙️ Ayarlar → 📲 Başka telefona taşı → **📤 Kod oluştur**; yeni telefonda **📥 Kodum var** → 8 haneli kodu yaz. Seviyeler, yıldızlar, güçler, takma ad, rozetler ve gruplar taşınır. Kod 24 saat geçerli ve tek kullanımlıktır.

1. Telefonda **https://kmlbil.github.io/pi-puzzle-party/** adresini aç.
2. Haritanın üstündeki **📲 Uygulamayı Yükle** düğmesine dokun.
   - **Android (Chrome):** kurulum penceresi açılır → **Yükle**
   - **iPhone (Safari):** düğme adımları gösterir → Paylaş → **Ana Ekrana Ekle**
3. Ana ekrandaki ikona dokun, oyun tam ekran açılır. Bir kez açtıktan sonra **internetsiz de** oynanır.

**⚙️ Ayarlar:** ses efektleri, müzik, titreşim ve ilerlemeyi sıfırlama. İlerlemen cihazında saklanır.

## 🛠️ Geliştirme

```
src/engine.js     Oyun motoru (alan katmanı: eşleşme, güçler, kombolar, engeller, hedefler; DOM'suz)
src/levelgen.js   Seviye tanımları (hedef türü, engeller, BOSS kuralı, buz deseni, tahta karakterleri)
src/app.html      Arayüz (motorun kare kare olaylarını canlandırır)
src/sprites.json  Karakter görselleri
tools/sim.js         Simülasyon botları
tools/calibrate.js   Zorluk kalibrasyonu  -> tools/levels.json
tools/validate.js    Bağımsız doğrulama   -> tools/validation.json
tools/test-engine.js Motor birim testleri
tools/test-tower.js  Matematik Kulesi motor testleri (sayı taşları, π Dizisi, kalibre kat verisi)
tools/calibrate-tower.js Kule zorluk kalibrasyonu + bağımsız doğrulama -> tools/tower.json
tools/fingerprint.js Değişmezlik kanıtı: 112 seviye + günlük + haftalık sabit tohumlu parmak izi -> tools/fingerprint.json
tools/ui_test.py     Uçtan uca tarayıcı testi (Playwright)
tools/build.js       src/* -> index.html (tek dosya; API adresi config.json'dan)
tools/test-server.js API testleri (yerel Worker'a karşı)
tools/ui_online_test.py  Çevrimiçi uçtan uca test
tools/ui_tower_test.py   Matematik Kulesi arayüz testi (çevrimdışı derleme)
server/worker.js     Cloudflare Worker: sıralama API'si (aynı motorla tekrar oynatma)
server/schema.sql    D1 veritabanı şeması (ilk istekte otomatik kurulur)
server/namefilter.js Takma ad filtresi (kaba / taklit adlar)
admin.html           Yönetim paneli: aktif oyuncu, geri dönüş, bırakılan durak, gerçek ↔ hedef, oyuncu gizle
tools/real-vs-bot.js Gerçek oyuncu verisiyle zorluk yeniden ayarı (--apply)
wrangler.toml        Worker ayarları — main dalına her push'ta Cloudflare otomatik yayınlar
```

```bash
node tools/test-engine.js && node tools/test-tower.js      # motor + kule testleri
node tools/fingerprint.js                                   # ana içerik birebir aynı mı? (--save yalnızca bilinçli oynanış değişikliğinde)
node tools/calibrate.js 0 2 & node tools/calibrate.js 1 2   # kalibrasyon (2 çekirdek)
node tools/calibrate.js merge 2
node tools/validate.js 400                                  # doğrulama
node tools/calibrate-tower.js                               # kule kalibrasyonu (≈20 sn)
node tools/build.js                                         # index.html üret
PI_API_URL= node tools/build.js && python3 -m http.server 8765 & python3 tools/ui_test.py   # tarayıcı testi (çevrimdışı derleme)
npx wrangler dev --local --port 8787                        # yerel API
PI_API_URL=http://127.0.0.1:8787 node tools/build.js        # yerel API ile derle
node tools/test-namefilter.mjs && WRANGLER=<wrangler yolu> node tools/test-server.js   # çevrimiçi takımlar temiz D1 ile (.wrangler/state sil)
python3 tools/ui_online_test.py && python3 tools/ui_social_test.py && python3 tools/ui_transfer_test.py
python3 tools/ui_admin_test.py && python3 tools/ui_en_test.py
PI_API_URL= node tools/build.js && python3 tools/ui_tower_test.py   # kule arayüzü
node tools/real-vs-bot.js                                   # gerçek oyuncu ↔ hedef raporu (canlı veri)
```

Kütüphane yok: HTML5 + CSS + saf JavaScript. Sesler ve müzik WebAudio ile anlık üretilir; ses dosyası yok.

## 🔒 Gizlilik

Ayrıntılı gizlilik politikası (Türkçe / English): [privacy.html](https://kmlbil.github.io/pi-puzzle-party/privacy.html). Google Play hazırlık paketi: [store/](store/README.md).

## 📄 Lisans

© 2026 Kemal (kmlbil) — **tüm hakları saklıdır.**

Kaynak kod yalnızca **incelenebilsin** diye açıktır; açık kaynak lisansı değildir. Kod, oyun tasarımı, seviye verileri, karakterler ve görseller sahibinin yazılı izni olmadan kopyalanamaz, değiştirilemez, başka yerde yayınlanamaz veya herhangi bir üründe kullanılamaz. Oyunu [resmi adresinden](https://kmlbil.github.io/pi-puzzle-party/) oynamak ve telefona yüklemek serbesttir.

Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
