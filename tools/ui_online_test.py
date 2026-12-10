# Çevrimiçi sıralama uçtan uca testi: gerçek tarayıcı + yerel Worker (wrangler dev :8787) + oyun (:8765)
# Oyun PI_API_URL=http://127.0.0.1:8787 ile derlenmiş olmalı.
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright

URL, API = "http://localhost:8765/", "http://127.0.0.1:8787"
results, errors = [], []
def check(c, n): results.append(bool(c)); print(("  ✓ " if c else "  ✗ ") + n, flush=True)
def api(path): return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, headers={"Origin": "http://localhost:8765"})).read())
def wait(pg, js, t=15):
    end = time.time() + t
    while time.time() < end:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    return False
def modal_open(pg): return pg.evaluate("document.getElementById('modal').classList.contains('show')")
def close_cards(pg):
    k = 0
    while k < 10 and modal_open(pg): pg.locator("#mcard .mbtns .btn").last.click(); pg.wait_for_timeout(150); k += 1

# Sayfa içinde gerçek oyun: her hamlede hedefe göre en iyi hamle (oyunun ipucu mantığı), gerçek doMove akışıyla
PLAY = """async (maxMoves) => {
  const P = window.__pi, E = P.E;
  let n = 0;
  while (P.G.s.moves > 0 && !(P.G.mode === 'level' && E.isWon(P.G.s)) && n < maxMoves) {
    while (P.busy) await new Promise(r => setTimeout(r, 30));
    const s = P.G.s, goal = P.G.spec.goal.type; let best = null, bv = -1;
    for (const m of E.legalMoves(s)) { const pv = E.previewMove(s, m);
      let v = pv.n * (pv.kind === 'match' ? 10 : pv.kind === 'combo' ? 20 : 15) + pv.c4 * 90 + pv.c5 * 220 + pv.bonus * 120 + pv.low * 1.5;
      if (goal === 'collect') v += pv.target * 45; if (goal === 'ice') v += pv.ice * 40;
      if (v > bv) { bv = v; best = m; } }
    await P.doMove(best); n++;
  }
  while (P.busy) await new Promise(r => setTimeout(r, 30));
  return { won: E.isWon(P.G.s), score: P.G.s.score, moves: P.G.moves.length };
}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(500)
    pid = pg.evaluate("window.__pi.progress.pid")

    print("1) Çevrimiçi özellikler görünür")
    check(pg.is_visible("#btnBoard"), "🏆 Sıralama düğmesi görünüyor")
    check(pg.evaluate("window.__pi.settings.online") is None, "henüz katılım sorulmadı (veri gönderilmiyor)")

    print("2) İlk gerçek galibiyet → katılım kartı")
    pg.evaluate("void window.__pi.startLevel(1)"); pg.wait_for_timeout(300); close_cards(pg)
    r = pg.evaluate(PLAY, 60)
    check(r["won"], f"seviye 1 gerçekten kazanıldı ({r['score']} puan, {r['moves']} hamle)")
    check(wait(pg, "document.getElementById('mcard').innerText.includes('Çevrimiçi sıralamaya katıl')", 6), "katılım kartı açıldı")
    pg.screenshot(path="/tmp/pi_shots/20_katil.png")
    pg.fill("#nickIn", "a"); pg.locator("#mcard .mbtns .btn").last.click(); pg.wait_for_timeout(200)
    check("2–16" in pg.inner_text("#nickErr") and modal_open(pg), "geçersiz ad uyarısı, kart açık kaldı")
    pg.fill("#nickIn", "Kemal Test"); pg.locator("#mcard .mbtns .btn").last.click()
    check(wait(pg, "window.__pi.settings.online === true", 8), "katıldı (takma ad sunucuda)")
    check(wait(pg, "document.getElementById('toast').innerText.includes('sıradasın')", 10), "galibiyet doğrulandı, sıra bildirimi geldi")
    lb = api("/api/leaderboard")
    me = [x for x in lb["top"] if x["name"] == "Kemal Test"]
    check(me and me[0]["max_level"] == 1, "sunucu sıralamasında: Kemal Test, seviye 1")
    pg.screenshot(path="/tmp/pi_shots/21_sira_bildirimi.png")

    print("3) Hileli istemci: oyundaki skoru elle şişir")
    pg.evaluate("void window.__pi.startLevel(4)"); pg.wait_for_timeout(300); close_cards(pg)
    with pg.expect_response(lambda resp: "/api/result" in resp.url, timeout=20000) as resp_info:
        pg.evaluate("""async () => { const P = window.__pi, E = P.E;
            const m = E.legalMoves(P.G.s)[0];
            P.G.s.score = P.G.spec.goal.value + 5000; P.G.shownScore = P.G.s.score;
            await P.doMove(m); while (P.busy) await new Promise(r => setTimeout(r, 30)); }""")
    rr = resp_info.value.json()
    check(pg.evaluate("window.__pi.E.isWon(window.__pi.G.s)"), "istemci 'kazandım' sanıyor")
    print("     sunucu yanıtı:", rr)
    check(rr.get("won") is not True and not rr.get("rank"), "sunucu tekrar oynattı: kazanma YOK (hile reddedildi)")
    check(not any(x["name"] == "Kemal Test" and x["max_level"] >= 4 for x in api("/api/leaderboard")["top"]), "sıralamada seviye 4 görünmüyor")
    pg.evaluate("document.getElementById('overlay').classList.remove('show')")

    print("4) Bağlantı yokken kuyruğa al, gelince gönder")
    pg.route("**/127.0.0.1:8787/api/result", lambda route: route.abort())
    pg.evaluate("void window.__pi.startLevel(2)"); pg.wait_for_timeout(300); close_cards(pg)
    r = pg.evaluate(PLAY, 60)
    check(r["won"], "seviye 2 kazanıldı (çevrimdışı)")
    check(wait(pg, "window.__pi.outbox().length === 1", 8), "sonuç kuyrukta bekliyor")
    pg.unroute("**/127.0.0.1:8787/api/result")
    pg.evaluate("window.dispatchEvent(new Event('online'))")
    check(wait(pg, "window.__pi.outbox().length === 0", 10), "bağlantı gelince gönderildi")
    me = [x for x in api("/api/leaderboard")["top"] if x["name"] == "Kemal Test"]
    check(me and me[0]["max_level"] == 2, "sunucu: seviye 2'ye çıktı")
    pg.evaluate("document.getElementById('overlay').classList.remove('show')")

    print("5) Günün bulmacası (25 gerçek hamle)")
    pg.evaluate("void window.__pi.startDaily()"); pg.wait_for_timeout(300); close_cards(pg)
    r = pg.evaluate(PLAY, 40)
    check(r["moves"] >= 25, f"günlük bitti ({r['score']} puan)")
    check(wait(pg, "document.getElementById('toast').innerText.includes('Günlük sıralamada')", 10), "günlük sıra bildirimi")
    day = pg.evaluate("window.__pi.G.spec.dateKey")
    d = api("/api/daily?day=" + day)
    check(d["top"] and d["top"][0]["name"] == "Kemal Test" and d["top"][0]["score"] == r["score"], "sunucu günlük skoru = oyundaki skor")
    pg.evaluate("window.__pi.showMap()")

    print("6) 🏆 Sıralama ekranı")
    pg.click("#btnBoard"); check(wait(pg, "document.querySelector('#lbBody .lb') !== null", 8), "Genel sekmesi yüklendi")
    check("Kemal Test" in pg.inner_text("#lbBody"), "listede Kemal Test")
    pg.screenshot(path="/tmp/pi_shots/22_siralama_genel.png")
    pg.click("[data-tab='gunluk']"); check(wait(pg, "document.getElementById('lbBody').innerText.includes('aynı tahtayla')", 8), "Günlük sekmesi")
    pg.screenshot(path="/tmp/pi_shots/23_siralama_gunluk.png")
    pg.click("[data-tab='zor']"); check(wait(pg, "!document.getElementById('lbBody').innerText.includes('Yükleniyor')", 8), "Zor seviyeler sekmesi")
    close_cards(pg)

    print("7) Gizlilik: listeden çık / ad değiştir / verilerimi sil")
    pg.click("#btnSettings"); pg.wait_for_timeout(200)
    check(pg.locator("[data-online='visible']").count() == 1, "ayarlarda çevrimiçi bölüm")
    pg.screenshot(path="/tmp/pi_shots/24_ayarlar_cevrimici.png")
    pg.click("[data-online='visible']"); pg.wait_for_timeout(700)
    check(not any(x["name"] == "Kemal Test" for x in api("/api/leaderboard")["top"]), "'Listede görün' kapalı → listede yok")
    pg.click("[data-online='visible']"); pg.wait_for_timeout(700)
    check(any(x["name"] == "Kemal Test" for x in api("/api/leaderboard")["top"]), "açınca geri geldi")
    pg.click("#nickBtn"); pg.wait_for_timeout(250); pg.fill("#nickIn", "Sem π"); pg.locator("#mcard .mbtns .btn").last.click()
    check(wait(pg, "window.__pi.progress.name === 'Sem π'", 6), "takma ad değişti")
    check(any(x["name"] == "Sem π" for x in api("/api/leaderboard")["top"]), "sunucuda yeni ad")
    close_cards(pg)
    pg.click("#btnSettings"); pg.wait_for_timeout(200)
    pg.click("#wipeBtn"); pg.click("#wipeBtn")
    check(wait(pg, "window.__pi.settings.online === false", 6), "çevrimiçi veriler silindi, katılım kapandı")
    check(not any(x["name"] == "Sem π" for x in api("/api/leaderboard")["top"]), "sunucuda iz kalmadı (genel)")
    check(not any(x["name"] == "Sem π" for x in api("/api/daily?day=" + day)["top"]), "sunucuda iz kalmadı (günlük)")
    check(pg.evaluate("window.__pi.progress.unlocked") >= 2, "yerel ilerleme korunuyor")
    b.close()

print("\nKonsol/sayfa hataları:", errors if errors else "yok")
ok = sum(results); print(f"Sonuç: {ok}/{len(results)} geçti", flush=True)
sys.exit(0 if ok == len(results) and not errors else 1)
