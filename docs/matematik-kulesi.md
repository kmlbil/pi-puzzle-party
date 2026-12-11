# 🧮 Matematik Kulesi — tasarım (v1, onaylı)

Durum: **3. aşama tamamlandı (zorluk + sunucu + rozet)** · 11.12.2026 — yayına hazır; 4. aşama beğeniye bağlı

## 0. Kararlar

| Soru | Karar |
|---|---|
| Ayrı mod mu, BOSS'ların yerine mi? | **Ayrı mod.** Ana 112 seviye, BOSS'lar, zorluk ayarı, sıralama ve ilerleme hiç değişmez. |
| Hangi bulmacalar? | **Önce yalnızca π Dizisi.** Asal Avı ve Hedef Toplam, oyuncular beğenirse sonraki sürümde. |
| Kule yıldızları güç puanına eklensin mi? | **Hayır.** Yalnızca kule içi ilerleme ve kozmetik ödül (rozet). |

## 1. Değişmezlik güvencesi

- Sayı taşları yalnızca kule seviyelerinde vardır (`spec.numbers` tanımlıysa).
- Ana seviyelerde motor, rastgele sayı üretecini **tek bir fazla çağrı yapmadan** eskisi gibi kullanır.
- **Kanıt testi:** değişiklikten önce ve sonra 112 seviyenin sabit tohumlu bot simülasyonunun parmak izi (skor, hamle, kare dizisi özeti) birebir aynı olmalı. Ayrıca sunucu ve arayüz testlerinin tamamı.

## 2. Sayı taşları

- Kule katlarında düşen her normal taş, belirli bir olasılıkla (π katlarında ~%25) 0–9 arası bir **rakam** taşır: `x.n`.
- Rakam yalnızca **normal taşlarda** bulunur. Kaya, gökkuşağı ve özel taşlar rakam taşımaz. 4'lü/5'li eşleşmede rakamlı taş özel taşa dönüşürse rakamı **patlamış sayılır**.
- Kilitli rakamlı taş: rakam, taş gerçekten patladığında sayılır (kafes kırılması yetmez).
- **Görünüm:** karakterin yüzünü kapatmayan **sol üst** köşede rozet. Sağ alt köşe kilit rozetinde; karakterlerin aksesuarları (şapka, taç) üst ortada ve sağ üstte. Rozet: koyu lacivert zemin, altın kenar, beyaz kalın rakam; 10 karakterin hepsinin renginde okunur kalır.

## 3. π Dizisi

- Hedef: π'nin ilk L basamağı (`3 1 4 1 5 9 2 6`). İmleç k; patlayan rakam `S[k]` ise k ilerler.
- **İşleme sırası:** bir hamledeki patlamalar kare (frame) sırasıyla, aynı karede satır-sütun sırasıyla işlenir. Böylece tek bir zincirde "3 sonra 1" iki adım ilerletebilir. Sıra deterministiktir, sunucuda birebir tekrarlanır.
- Yanlış rakam: sayılmaz, ceza yok.
- **Takılma önleme:** yeni düşen rakamlı taşlarda sıradaki rakamın çıkma olasılığı artırılır (ör. %35). Tahtada sıradaki rakam hiç yoksa ilk düşen rakamlı taş garanti o rakamdır. Hepsi tohuma bağlı, sunucuda tekrarlanabilir.
- Kazanma: dizi tamamlanınca. Kaybetme: hamle biterse. Yıldızlar: kalan hamleye göre (toplama seviyeleri gibi).

## 4. Arayüz

- **Dizi şeridi:** hedef çubuğunun yerinde `3 · 1 · 4 · _ · _`. Tamamlananlar yeşil ✓, sıradaki rakam nabız gibi parlar.
- **Geri bildirim:** doğru rakam → "Eureka!" yazısı + yükselen ses + rozetten şerit kutusuna uçan rakam. Yanlış rakam → rozet üstünde kısa bir ✕ (ceza yok, yalnızca bilgi).
- **Kule ekranı:** mevcut harita bileşeniyle aynı dilde, aşağıdan yukarı 16 kat. Her katta kilit, yıldızlar ve bulmaca simgesi (π). Henüz eklenmemiş bulmaca türlerinin katları "yakında" olarak kilitli görünür.
- **Giriş:** haritada **🧮 Kule** düğmesi, mor/altın vurgulu.
- **Tanıtım kartı:** ilk girişte "π'nin basamaklarını sırayla patlat" anlatımı ve örnek rozetli bir taş.

## 5. Kat yapısı (1. sürüm)

| Kat | Bulmaca | Açılma koşulu |
|---|---|---|
| 1–5 | π Dizisi: 3, 4, 5, 6, 7 basamak | Ana haritada ilgili durağın BOSS'u geçilmiş (kat k → seviye 7k) **ve** önceki kat geçilmiş |
| 6–15 | *yakında* (Asal Avı, Hedef Toplam) | kilitli |
| 16 | *yakında*: final, π'nin 8 basamağı + Yokluk | kilitli |

## 6. Zorluk ayarı

- Botun π sezgisi: sıradaki rakamı patlatan hamleye büyük ağırlık, ardından mevcut puan sezgisi.
- Her kat için hedef geçme oranı (1. kat yüksek, 5. kat orta). Hamle sayısı, botun "diziyi bitirmek için gereken hamle" dağılımının kantilinden bulunur; bağımsız doğrulama.

## 7. Ödüller

- Kat başına 1–3 kule yıldızı. **Güç puanına eklenmez**, ana ekonomi korunur.
- Rozet: **🧮 Matematik Ustası**, kuledeki tüm açık katlar 3 yıldızla ya da kule tamamlanınca (son tanım, kule 16 kat olunca netleşecek).
- Kule oyunları sunucuda doğrulanır; ana sıralamaya girmez. "Kule" sıralama sekmesi isteğe bağlı, sonraki aşama.

## 8. Aşamalar

1. **Motor:** sayı taşları + π Dizisi (yalnızca kule spec'lerinde), değişmezlik testi, birim testleri.
2. **Arayüz:** Kule ekranı, rozet, dizi şeridi, efektler, tanıtım kartı, Türkçe/İngilizce. Kat 1–5 oynanabilir.
3. **Zorluk ayarı ve sunucu:** 5 katın kalibrasyonu, sunucu doğrulaması, Matematik Ustası rozeti. Bütün testler, yayın.
4. *(Beğenilirse)* Asal Avı ve Hedef Toplam, kat 6–16.

## 8.1 1. aşama sonucu (motor)

- **Parmak izi** (`tools/fingerprint.js`, referans `99041ce83b982f0c`): 112 seviye × 2 oyun (iyi bot kayıtsız, zayıf bot kare görüntülü) + 7 günlük + 7 haftalık tahta; her hamlede hamle, kareler, tahta, buz, puan, hamle, toplanan. Değişiklikten önce ve sonra **birebir aynı**. Hassasiyet sınandı: tek bir fazla `rand()` çağrısı yakalanıyor.
- **Motor:** `spec.numbers = {rate, boost}` sayı taşlarını açar; hedef `{type:"sequence", seq}`. Rakam hücrede `n`; kareye `digits: [{i, n, ok}]` (yalnızca kulede). `previewMove().seq` botun π sezgisi için. `levelgen.towerSpec(k)` kat 1–5 (palet ve engeller durak k'nın BOSS'undan, kaya yağmuru yok).
- **Testler:** `tools/test-tower.js` 83/83; mevcut takımların tamamı yeşil (motor 41, ad filtresi 80, sunucu 111, arayüz 46+31+31+14+14+6). Testlerin ısırdığı bozma denemeleriyle doğrulandı (ters sıra, garanti yok, kilitte sayma).
- **Not (3. aşamaya):** geçici hamle sayısı `10 + 3L` çok cömert; iyi bot kat 1–5'i %99–100 geçiyor, ortalama 15–17 hamle artırarak. Kalibrasyon hedef geçme oranına göre hamleyi daraltacak.

## 8.2 2. aşama sonucu (arayüz)

- **Giriş:** haritada mor/altın **🧮 Kule** düğmesi → kule ekranı: aşağıdan yukarı 16 kat. Kat 1–5 π Dizisi; açık katta düğüm + π rozeti + yıldızlar; kilitli katta koşul (Seviye 7k BOSS / önce önceki kat), dokununca bildirim. Kat 6–15 "yakında", kat 16 final.
- **Oyun:** HUD "Kule · Kat k"; hedef satırında dizi şeridi (tamamlanan yeşil ✓, sıradaki nabız gibi parlar, kalanlar `_`). Rakam rozeti sol üstte: lacivert zemin, altın kenar, beyaz rakam (10 karakterde okunurluğu gözle denetlendi).
- **Geri bildirim:** doğru rakam → "Eureka!", rakam rozetten şeritteki kutusuna uçar, kutu parlar, adım adım yükselen ses. Şerit, uçuş inince ilerler; kazanma ekranı uçuşlar bitince açılır. Yanlış rakam → kısa kırmızı ✕, ceza yok.
- **Kayıt:** `progress.tower = {kat: yıldız}`; ana yıldızlar ve güç puanı değişmez; aktarım koduyla taşınır. Kule sonuçları **henüz sunucuya gönderilmez** (3. aşama).
- **Tanıtım kartı** ilk girişte (örnek rozetli taş). Türkçe + İngilizce. İpucu (💡) sıradaki rakamı önceliklendirir.
- **Testler:** `tools/ui_tower_test.py` 46/46 (3 tur kararlı); tüm eski takımlar yeşil, parmak izi birebir aynı.
- **Bilinen:** hamle sayıları kalibrasyon öncesi geçici ve cömert (3. aşama).

## 8.3 3. aşama sonucu (zorluk ayarı, sunucu, rozet)

- **Kalibrasyon** (`tools/calibrate-tower.js` → `tools/tower.json`): kat başına 1500 bot oyunu; hamle = net ihtiyaç dağılımının hedef kantili; yıldız eşikleri hedefin ×0,5 / ×0,2'si. Ardından farklı tohumlarla bağımsız doğrulama (1000 oyun):

  | Kat | Basamak | Hamle | ★★ / ★★★ kalan | Hedef | İyi bot | 3★ | Zayıf bot |
  |---|---|---|---|---|---|---|---|
  | 1 | 3 | 8 | 4 / 5 | %92 | %94,3 | %40 | %47 |
  | 2 | 4 | 9 | 4 / 5 | %85 | %91,7 | %35 | %29 |
  | 3 | 5 | 10 | 3 / 5 | %77 | %82,8 | %23 | %15 |
  | 4 | 6 | 15 | 4 / 7 | %69 | %73,0 | %19 | %14 |
  | 5 | 7 | 15 | 3 / 6 | %60 | %57,9 | %16 | %6 |

  Kısa katlarda tek hamle oranı 8–10 puan oynatır; sapma bilerek kolay yönde bırakıldı. Gerçek oyuncu verisi (`/api/tower/stats`) birikince yeniden ayarlanabilir.
- **Sunucu:** `POST /api/tower {id, floor, seed, moves, upg}` aynı motor + aynı kat ayarıyla tekrar oynatır (geçersiz hamle, kazandıktan sonra hamle, yarım oyun → 422; kapalı kat, hak edilmemiş güç → 400). `tower_results` (kat başına en iyi yıldız / kalan hamle) ve anonim `tower_stats`; **ana sıralamaya girmez**. "Verilerimi sil" kule sonuçlarını da siler. Açılma koşulu istemcide (çevrimdışı kazanılan BOSS'lar sunucuda kayıtlı olmayabilir).
- **🧮 Matematik Ustası** (`kule`): kat 1–5'in hepsi 3 yıldız → sunucu rozeti bir kez verir; rozet sekmesinde 7. rozet.
- **İstemci:** kule sonucu yalnızca sıralamaya katılmış oyuncudan gider (katılım kulede sorulmaz); bağlantı yoksa giden kutusunda bekler.
- **Kurallar kartı:** ❓ "Nasıl oynanır?" → 📖 Kurallar (hamle, ne oluşur, hangi taş neyle, engeller, hedef/yıldız, kule) + ⚡ Güçler; Ayarlar'dan da açılır. Metin motorun davranışından birebir çıkarıldı (ör. yalnızca düz 4'lü/5'li özel taş yapar, kilitli taş eşleşmeye katılır).
- **Testler:** sunucu 132 (kule bölümü 21), kule motoru 105, kule arayüzü 58 (çevrimiçi derlemede 61: gerçek sunucuya gönderim); tüm eski takımlar yeşil; parmak izi birebir aynı.

## 9. Ertelenen fikirler (tasarım notları)

- Asal Avında asal sayıların rozet renginin farklı olması: öğretici ama kolaylaştırır. Ayarlardan açılabilen bir "ipucu" seçeneği olarak değerlendirilecek.
- Hedef Toplam aşımında "Aşım! (Sıfırlandı)" yazısı + sarsıntı + kırmızıya dönen sayaç.
