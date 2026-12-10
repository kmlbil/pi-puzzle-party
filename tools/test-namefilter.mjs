// Takma ad filtresi testleri: kaba adlar reddedilmeli, masum adlar (yanlış pozitif tuzakları) kabul edilmeli
import { blockedReason } from "../server/namefilter.js";
const BAD = ["amk", "AQ", "s.i.k.t.i.r", "S1KT1R", "siiiktir git", "orospu", "0r0spu", "Oros pu", "amına koyim",
  "Amcık", "pezevenk", "Yarrak", "kahpe", "Şerefsiz", "kaltak", "piç", "PİÇ", "ibne", "göt", "gotveren",
  "fuck you", "FUCKER", "sh1t", "b1tch", "nigga", "asshole", "admin", "Admin_01", "moderator", "Yönetici",
  "PiPuzzle", "hitler", "nazi", "sex123", "porno", "gavat", "yavşak", "taşak", "sikik", "siker"];
const GOOD = ["Kemal", "Sem π", "Kemal Test", "Klasik", "Klasik Tir", "Nazik", "Kayarak", "Uyarak", "Ananas", "Gotik",
  "Sussex", "Amca", "Ama", "Amasya", "Sıkı", "Sıkıntı", "Sıkışık", "Siklon", "Sikke", "Amina", "Dâhi",
  "Bilge", "Hayalet", "Pi Ustası", "Picasso", "Fukara", "Ayşe Kerim", "Dickens", "Gamze_07", "Mert.34",
  "Çağrı", "Gökhan", "Ömer", "Assassin", "Bass", "Pasta", "Kapuska", "Gayret", "Ibrahim", "Sıktı"];
let ok = 0, n = 0;
for (const x of BAD) { n++; const r = blockedReason(x); if (r) ok++; else console.log("  ✗ kaçtı:", x); }
for (const x of GOOD) { n++; const r = blockedReason(x); if (!r) ok++; else console.log("  ✗ yanlış red:", x, "←", r); }
console.log(`Ad filtresi: ${ok}/${n} geçti (${BAD.length} kaba, ${GOOD.length} masum)`);
process.exit(ok === n ? 0 : 1);
