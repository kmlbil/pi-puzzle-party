// Pi Puzzle Party — derleme: src/* -> index.html (tek dosya)
// Kullanım: node tools/build.js
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

const url = "https://kmlbil.github.io/pi-puzzle-party/";
const desc = "π karakterli, matematik temalı eşleştir-3 oyunu. 10 karakter, 112 seviye, kombolar ve günün bulmacası. Tarayıcıda oyna, telefona kur!";
const meta = `<meta name="description" content="${desc}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Pi Puzzle Party">
<meta property="og:locale" content="tr_TR">
<meta property="og:url" content="${url}">
<meta property="og:title" content="Pi Puzzle Party 🥧">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="${url}og-image.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Pi Puzzle Party oyununun 10 π karakteri">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Pi Puzzle Party 🥧">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${url}og-image.png">`;

const levels = JSON.parse(read("tools/levels.json"));
const slim = levels.map(r => { const o = Object.assign({}, r); delete o.level; delete o.type; delete o.target; delete o.median; return o; });

let html = read("src/app.html");
const inject = (marker, value) => {
  if (html.split(marker).length !== 2) throw new Error("yer tutucu bulunamadı ya da birden fazla: " + marker);
  html = html.split(marker).join(value);
};
inject("<!--__META__-->", meta);
inject("/*__ENGINE__*/", read("src/engine.js"));
inject("/*__LEVELGEN__*/", read("src/levelgen.js"));
inject("__SPRITES_JSON__", read("src/sprites.json").trim());
inject("__LEVEL_DATA__", JSON.stringify(slim));
const tower = JSON.parse(read("tools/tower.json")).map(r => ({ moves: r.moves, m2: r.m2, m3: r.m3 }));
inject("__TOWER_DATA__", JSON.stringify(tower));
// Çevrimiçi sıralama sunucusu: PI_API_URL ortam değişkeni (test) > config.json
const cfg = fs.existsSync(path.join(root, "config.json")) ? JSON.parse(read("config.json")) : {};
const apiUrl = (process.env.PI_API_URL != null ? process.env.PI_API_URL : (cfg.apiUrl || "")).replace(/\/+$/, "");
inject("__API_URL__", JSON.stringify(apiUrl));
if (/<\/script>/i.test(read("src/engine.js") + read("src/levelgen.js"))) throw new Error("script içinde </script> var");
fs.writeFileSync(path.join(root, "index.html"), html);
console.log("index.html:", Math.round(html.length / 1024), "KB ·", levels.length, "seviye · API:", apiUrl || "(kapalı)");
