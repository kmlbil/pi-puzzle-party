// Takma ad filtresi — kaba / hakaret içeren ve yetkili taklidi yapan adları reddeder.
//
// Yöntem (üç katman):
//   1) Katlama: Türkçe küçük harf → aksan/ş/ğ/ı katlama → "leet" çözümü (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, 8→b, 9→g, @→a, $→s)
//   2) Belirteçleme: harf olmayan her şey ayırıcıdır; "s.i.k" / "s i k" gibi tek harfli diziler birleştirilir.
//      Her belirteç ayrıca tekrar harfleri sıkıştırılmış haliyle de denenir ("siiiik" → "sik").
//   3) Üç liste:
//      SUBSTR — uzun ve masum kelimelerde geçmeyen kökler: belirtecin İÇİNDE geçmesi yeter
//      PREFIX — belirteç bu kökle BAŞLARSA (ör. "sikt…"; ama "klasik", "kayarak", "nazik", "Amina" serbest)
//      EXACT  — yalnızca belirtecin kendisi (kısa kısaltmalar: "amk", "aq", "oc", "am", "nazi" …)
//
// Bilerek dar tutuldu: yanlış pozitif (masum adı reddetmek) oyuncuyu kaçırır; kaçan bir ad
// yönetim sayfasından tek tıkla gizlenebilir.

const SUBSTR = [
  // Türkçe
  "orospu", "orosbu", "amcik", "amcig", "pezeven", "yarrak", "kahpe", "fahise", "kerhane", "yavsak",
  "serefsiz", "kaltak", "gotveren", "gotlek", "siktir", "sikerim", "sikeyim", "aminakoy", "aminakoyim",
  "anaskm", "anasinisik", "avradini", "dalyarak", "ibnelik",
  // İngilizce
  "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "faggot", "whore", "pussy", "asshole",
  "porn", "dildo", "rapist", "hitler",
  // yetkili taklidi
  "pipuzzle", "moderator", "yonetici"
];
const PREFIX = [
  "siktim", "siktig", "siker", "sikey", "sikik", "sokuk", "yarak", "aminak", "anani", "ananin",
  "ibne", "gotun", "gotos", "tasak", "tassak", "gavat", "slut", "sex", "porno", "admin"
];
const EXACT = [
  "am", "amk", "amq", "aq", "oc", "mk", "sik", "got", "pic", "pust", "yarak", "ibne", "nazi", "dick", "sikis",
  "rape", "ass", "fag", "admin", "root", "sistem", "system", "resmi", "official"
];

const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "@": "a", "$": "s", "!": "i" };
const FOLD = { "ı": "i", "İ": "i", "ş": "s", "ğ": "g", "ü": "u", "ö": "o", "ç": "c", "â": "a", "î": "i", "û": "u" };

export function fold(name) {
  let s = String(name).toLocaleLowerCase("tr");
  s = s.replace(/[ışğüöçâîûİ]/g, ch => FOLD[ch] || ch);
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");      // kalan aksanlar (é, ñ …)
  s = s.replace(/[0-9@$!]/g, ch => LEET[ch]);
  return s;
}

/** Katlanmış belirteçler: tek harfli diziler birleştirilmiş, tekrarlı ve tekrarsız biçimleriyle. */
export function tokens(name) {
  const raw = fold(name).split(/[^a-z]+/).filter(Boolean);
  const merged = [];
  for (let i = 0; i < raw.length; ) {
    if (raw[i].length === 1) {                  // "s.i.k.t.i.r" → "siktir"
      let j = i, w = "";
      while (j < raw.length && raw[j].length === 1) w += raw[j++];
      merged.push(w); i = j;
    } else merged.push(raw[i++]);
  }
  const out = new Set();
  for (const t of merged) { out.add(t); out.add(t.replace(/(.)\1+/g, "$1")); }
  return [...out];
}

/** Ad kabul edilmezse eşleşen kök (iç kullanım), edilirse null. */
export function blockedReason(name) {
  for (const t of tokens(name)) {
    if (EXACT.includes(t)) return t;
    for (const p of PREFIX) if (t.startsWith(p)) return p;
    for (const w of SUBSTR) if (t.includes(w)) return w;
  }
  // Boşlukla bölünmüş uzun kökler ("amina koyim", "oros pu" gibi; kısa kökler burada aranmaz): tüm adın harf dizisinde ara
  const joined = fold(name).replace(/[^a-z]/g, "");
  for (const w of ["aminakoy", "anasinisik", "orospu", "amcik"]) if (joined.includes(w)) return w;
  return null;
}

export const nameAllowed = name => blockedReason(name) === null;

/** Benzersizlik anahtarı: "Kemal" = "kemal" = "KEMAL" = "Ke mal" = "Kemal_" ; "Şükrü" = "sukru". Rakamlar korunur ("Ali1" ≠ "Ali2"). */
export function nameKey(name) {
  let s = String(name).toLocaleLowerCase("tr");
  s = s.replace(/[ışğüöçâîûİ]/g, ch => FOLD[ch] || ch);
  s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return s.replace(/[\s_.\-]+/g, "");
}
