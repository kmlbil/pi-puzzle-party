// Pi Puzzle Party — simülasyon botları (oyunla AYNI motoru kullanır: src/engine.js + src/levelgen.js)
//   greedy : "iyi oyuncu"  — her hamlede tüm geçerli hamleleri değerlendirir, hedefe göre en iyisini seçer
//   random : "zayıf oyuncu" — rastgele geçerli hamle
"use strict";
const E = require("../src/engine.js");
const LG = require("../src/levelgen.js");

// Kalibrasyon varsayımı: oyuncu yıldızlarıyla güçlerini makul ölçüde yükseltir
function upgradeLevelFor(world) { return world <= 4 ? 1 : world <= 10 ? 2 : 3; }
const upgradesFor = world => new Array(10).fill(upgradeLevelFor(world));

function moveValue(s, pv) {
  const goal = s.spec.goal.type;
  const mul = pv.kind === "match" ? 10 : pv.kind === "combo" ? 20 : 15;
  let v = pv.n * mul + pv.c4 * 90 + pv.c5 * 220 + pv.bonus * 120 + pv.stones * 12 + pv.low * 1.5;
  if (goal === "collect") v += pv.target * 45;
  if (goal === "ice") v += pv.ice * 40;
  if (goal === "sequence") v += pv.seq * 2000;              // kule: sıradaki rakamı patlatan hamle önce
  return v;
}

function chooseMove(s, bot, rand) {
  const moves = E.legalMoves(s);
  if (!moves.length) return null;
  if (bot === "random") return moves[Math.floor(rand() * moves.length)];
  let best = null, bv = -1;
  for (const m of moves) { const v = moveValue(s, E.previewMove(s, m)) + rand() * 0.01; if (v > bv) { bv = v; best = m; } }
  return best;
}

/**
 * Bir seviyeyi oynatır.
 * mode 'budget'   : tüm hamleler oynanır (puan dağılımı için), hedef hiç kazanılmaz sayılır
 * mode 'objective': hedefe ulaşana kadar (en fazla maxMoves); ulaşıldığı andaki net hamle ihtiyacı döner
 */
function playSpec(spec, bot, rand, upgrades, mode) {
  const s = E.createState(spec, { rand, upgrades });
  while (s.moves > 0) {
    const m = chooseMove(s, bot, rand);
    if (!m) break;
    E.applyMove(s, m, false);
    if (mode === "objective" && E.isWon(s)) return { won: true, need: s.netNeed, score: s.score, left: s.moves };
  }
  return { won: mode === "budget" ? false : E.isWon(s), need: Infinity, score: s.score, left: s.moves };
}

module.exports = { upgradeLevelFor, upgradesFor, moveValue, chooseMove, playSpec };
