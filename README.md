<div align="center">

# 🥧 Pi Puzzle Party

**π karakterli, matematik temalı eşleştir-3 (match-3) oyunu**

### [▶️ Hemen Oyna](https://kmlbil.github.io/pi-puzzle-party/)

Kurulum yok, indirme yok — tarayıcıda açılır, telefona ana ekran uygulaması olarak eklenir.

<img src="docs/karakterler.png" alt="Pi Puzzle Party karakterleri" width="720">

</div>

---

## 🎮 Nasıl Oynanır

Yan yana iki π karakterinin yerini değiştirerek **aynı renkten 3 veya daha fazlasını** yan yana ya da alt alta diz. Eşleşen taşlar patlar, yukarıdakiler düşer, zincirleme eşleşmeler (combo) çarpanla ekstra puan getirir.

**4 veya daha fazla eşleştirirsen** o karakterin **altın parıltılı özel taşı** doğar. Üstüne dokun ya da yanındakiyle takas et, karakterin kendine özgü gücü devreye girsin.

Her seviyede hedef puana sınırlı hamleyle ulaşmaya çalışırsın. Hedefi ne kadar aşarsan o kadar çok yıldız (⭐ 1–3) kazanırsın.

<div align="center">
<table>
<tr>
<td align="center"><img src="docs/harita.png" width="230"><br><sub><b>π Dünyası haritası</b></sub></td>
<td align="center"><img src="docs/oyun.png" width="230"><br><sub><b>İlk duraklar (6 karakter)</b></sub></td>
<td align="center"><img src="docs/oyun-ileri.png" width="230"><br><sub><b>Son durak (10 karakter)</b></sub></td>
</tr>
</table>
</div>

## ✨ Karakterler ve Özel Güçleri

| | Karakter | Özel güç | Etki |
|---|---|---|---|
| 🔴 | **Sinirli** | Çapraz Patlama | 3×3 alanı patlatır |
| 🔵 | **Mutlu** | Renk Şenliği | Rastgele bir rengin tüm taşlarını süpürür |
| 🟢 | **Uykulu** | Dinlenme | Tüm sütunu temizler, **+1 hamle** |
| 🟡 | **Şaşkın** | Kaos | Tahtadan dağınık 9 taşı patlatır |
| 🟣 | **Havalı** | Işın | Satır + sütun boyunca ışın patlaması |
| 🩷 | **Aşık** | Aşk Dalgası | Artı (+) şeklinde geniş temizlik |
| 🟠 | **Kararlı** | Çapraz Işın | İki köşegen boyunca (X) temizlik |
| 🩵 | **Dâhi** | Akıllı Süpürme | Tahtadaki en kalabalık rengi temizler |
| ⚪ | **Hayalet** | Yok Oluş | Elmas şeklinde alanı yok eder, **+2 hamle** |
| 🟤 | **Bilge** | Büyük Bilgelik | Satır + sütun + 4×4 — en güçlü final gücü |

## 🗺️ π Dünyası

Oyun **16 durak × 7 seviye = 112 seviyeden** oluşur. Her durağın 7. seviyesi bir **BOSS** seviyesidir (daha yüksek hedef, +2 hamle). Seviyeyi geçtikçe bir sonraki açılır, harita aşağıdan yukarı tırmanır.

Yeni karakterler yolculuk boyunca sahaya katılır: **Kararlı** 4. durakta, **Dâhi** 8. durakta, **Hayalet** 12. durakta, **Bilge** ise son durak olan 16. durakta gelir.

| # | Durak | # | Durak |
|---|---|---|---|
| 1 | π Vadisi 🌱 | 9 | Olasılık Limanı ⚓ |
| 2 | Sayılar Ormanı 🌲 | 10 | Matris Labirenti 🧩 |
| 3 | Kesir Mağaraları 💎 | 11 | Türev Uçurumu 🪂 |
| 4 | Sonsuzluk Çölü ♾️ | 12 | İntegral Nehri 🌊 |
| 5 | Teorem Zirvesi ⛰️ | 13 | Fraktal Ormanı ❄️ |
| 6 | Geometri Adaları 🏝️ | 14 | Kuantum Boşluğu 🌌 |
| 7 | Asal Bataklığı 🐸 | 15 | Kaos Fırtınası 🌀 |
| 8 | Logaritma Vadisi 📉 | 16 | Efsane Kalesi 🏰 |

## 📱 Telefona Kurulum

1. Telefonda **https://kmlbil.github.io/pi-puzzle-party/** adresini aç.
2. Haritanın üstündeki **📲 Uygulamayı Yükle** düğmesine dokun.
   - **Android (Chrome):** kurulum penceresi açılır → **Yükle**
   - **iPhone (Safari):** düğme adımları gösterir → Paylaş → **Ana Ekrana Ekle**
3. Ana ekrandaki ikona dokun, oyun tam ekran açılır. Bir kez açtıktan sonra **internetsiz de** oynanır.

İlerlemen (açılan seviyeler, yıldızlar) cihazında saklanır.

## 🛠️ Teknik

- Tek dosya: `index.html` (HTML5 + CSS + saf JavaScript, kütüphane yok)
- Karakter görselleri dosyanın içine gömülü
- Sesler WebAudio ile anlık üretilir, ses dosyası yok
- İlerleme kaydı `localStorage` ile
- PWA: `manifest.webmanifest` + `sw.js` ile telefona kurulur, çevrimdışı çalışır

## 📄 Lisans

- **Kaynak kod** (HTML/CSS/JavaScript, `sw.js`, manifest): [MIT](LICENSE)
- **Karakterler ve görseller** (10 π karakterinin tasarımları, adları, ikonlar, ekran görüntüleri): © 2026 Kemal (kmlbil), **tüm hakları saklıdır**

Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
