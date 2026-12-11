# Matematik Kulesi arayüz testi (çevrimdışı derleme: PI_API_URL= node tools/build.js; repo kökünde python3 -m http.server 8765)
import sys, time
from playwright.sync_api import sync_playwright

URL, SHOTS = "http://localhost:8765/", "/tmp/pi_shots/"
ok_n, bad = 0, []
errors = []
def check(cond, name):
    global ok_n
    if cond: ok_n += 1; print("  ✓", name)
    else: bad.append(name); print("  ✗", name)
def modal_open(pg): return pg.evaluate("document.getElementById('modal').classList.contains('show')")
def close_cards(pg, n=10):
    k = 0
    while k < n and modal_open(pg):
        pg.locator("#mcard .mbtns .btn").last.click(); pg.wait_for_timeout(120); k += 1
def wait_idle(pg, t=15.0):
    for _ in range(int(t * 20)):
        if not pg.evaluate("window.__pi.busy"): return
        pg.wait_for_timeout(50)
BEST = """() => { const P = window.__pi, s = P.G.s, E = P.E; let best = null, bv = -1;
  for (const m of E.legalMoves(s)) { const pv = E.previewMove(s, m); const v = (pv.seq || 0) * 2000 + pv.n * 10 + pv.c4 * 90 + pv.c5 * 220; if (v > bv) { bv = v; best = m; } }
  return best; }"""
STATE = """() => { const G = window.__pi.G; return { seq: G.s.seqPos, shown: G.seqShown, ok: document.querySelectorAll('#seqStrip .d.ok').length,
  moves: G.s.moves, won: window.__pi.E.isWon(G.s), over: document.getElementById('overlay').classList.contains('show') }; }"""

def play_to_end(pg, cap=60):
    syncs = True
    for _ in range(cap):
        if pg.evaluate("document.getElementById('overlay').classList.contains('show')"): break
        m = pg.evaluate(BEST)
        if not m: break
        pg.evaluate("m => window.__pi.doMove(m)", m); pg.wait_for_timeout(60); wait_idle(pg)
        st = pg.evaluate(STATE)
        if not st["over"] and (st["shown"] != st["seq"] or st["ok"] != st["seq"]): syncs = False
    return syncs

with sync_playwright() as p:
    import os; os.makedirs(SHOTS, exist_ok=True)
    b = p.chromium.launch()
    ctx = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" else None)
    pg.goto(URL); pg.wait_for_timeout(500)
    pg.evaluate("window.__pi.progress.seen = {welcome:1}")

    print("1) Harita düğmesi ve kilitli kule")
    check(pg.is_visible("#btnTower") and "Kule" in pg.inner_text("#btnTower"), "haritada 🧮 Kule düğmesi")
    pg.click("#btnTower"); pg.wait_for_timeout(250)
    check(pg.is_visible("#towerScreen") and not pg.is_visible("#mapScreen"), "kule ekranı açıldı")
    check(pg.locator("#towerPath .floor").count() == 16, "16 kat")
    check(pg.locator("#towerPath .floor.open").count() == 0, "BOSS geçilmeden hiçbir kat açık değil")
    f1 = pg.locator('#towerPath .floor[data-floor="1"]')
    check("Seviye 7" in f1.inner_text(), "kat 1 açılma koşulu: Seviye 7 (BOSS)")
    check(pg.locator("#towerPath .floor.soon").count() == 11, "kat 6–16 'yakında'")
    check("Final" in pg.inner_text('#towerPath .floor[data-floor="16"]'), "kat 16 final")
    first_y = pg.evaluate("document.querySelector('#towerPath .floor[data-floor=\"1\"]').getBoundingClientRect().top")
    top_y = pg.evaluate("document.querySelector('#towerPath .floor[data-floor=\"16\"]').getBoundingClientRect().top")
    check(first_y > top_y, "kat 1 altta, kat 16 üstte (aşağıdan yukarı)")
    f1.click(); pg.wait_for_timeout(200)
    check(pg.evaluate("document.getElementById('toast').classList.contains('show')") and "Seviye 7" in pg.inner_text("#toast"), "kilitli kata dokununca koşul bildirimi")
    pg.screenshot(path=SHOTS + "t1_kule_kilitli.png")

    print("2) Açılma: BOSS 7 geçildi → kat 1; kat 2 hem BOSS 14 hem kat 1 ister")
    pg.evaluate("Object.assign(window.__pi.progress, {unlocked: 15, stars: {7: 3, 14: 2}}); window.__pi.showTower()"); pg.wait_for_timeout(200)
    check(pg.locator("#towerPath .floor.open").count() == 1, "yalnızca kat 1 açık")
    check("Kat 1" in pg.inner_text('#towerPath .floor[data-floor="2"]'), "kat 2: önce kat 1")
    stars_before = pg.evaluate("Object.values(window.__pi.progress.stars).reduce((a,b)=>a+b,0)")
    pg.click("#btnTowerBack"); pg.wait_for_timeout(150)
    check(pg.is_visible("#mapScreen") and not pg.is_visible("#towerScreen"), "geri: haritaya dönüş")
    pg.click("#btnTower"); pg.wait_for_timeout(150)

    print("3) Kat 1: tanıtım kartı, HUD, şerit, rozetler")
    pg.locator('#towerPath .floor[data-floor="1"]').click(); pg.wait_for_timeout(300)
    check(modal_open(pg) and "Matematik Kulesi" in pg.inner_text("#mcard") and pg.locator("#mcard .demo-tile .numbadge").count() == 1, "tanıtım kartı + örnek rozetli taş")
    pg.screenshot(path=SHOTS + "t2_tanitim.png")
    close_cards(pg)
    check(pg.inner_text("#lvlLabel").strip().upper() == "KULE" and pg.inner_text("#lvlV") == "Kat 1", "HUD: Kule · Kat 1")
    check(pg.locator("#seqStrip .d").count() == 3 and pg.inner_text("#seqStrip .d.next") == "3", "şerit 3 kutu, sıradaki 3 parlıyor")
    check(pg.inner_text("#goalIcon") == "π", "hedef simgesi π")
    nd = pg.evaluate("window.__pi.G.s.grid.filter(x=>x&&x.n!==undefined).length")
    check(nd > 0 and pg.locator("#board .numbadge").count() == nd, f"tahtadaki rozet sayısı = rakamlı taş sayısı ({nd})")
    pos = pg.evaluate("""() => { const b = document.querySelector('#board .numbadge'), c = b.closest('.cell'); const r = b.getBoundingClientRect(), q = c.getBoundingClientRect();
      return { l: r.left - q.left, t: r.top - q.top, w: r.width, cw: q.width }; }""")
    check(pos["l"] < 5 and pos["t"] < 5 and pos["w"] < pos["cw"] * 0.5, f"rozet sol üst köşede ({pos['l']:.0f},{pos['t']:.0f}), hücrenin yarısından küçük")
    style = pg.evaluate("getComputedStyle(document.querySelector('#board .numbadge')).backgroundColor + '|' + getComputedStyle(document.querySelector('#board .numbadge')).color")
    check(style == "rgb(22, 32, 74)|rgb(255, 255, 255)", "rozet: koyu lacivert zemin, beyaz rakam")
    check(pg.evaluate("window.__pi.G.s.grid.every(x => !x || x.n === undefined || (x.sp === 0 && x.t >= 0))"), "rakam yalnızca normal taşlarda")
    pg.screenshot(path=SHOTS + "t3_kat1_tahta.png")

    print("4) Oyna: şerit motorla eşzamanlı, kazanma, kayıt")
    out_before = pg.evaluate("window.__pi.outbox().length")
    check(pg.evaluate("window.__pi.G.s.moves") == 8, "kat 1 kalibre hamle sayısı (8)")
    pg.evaluate("window.__pi.G.s.moves += 20")        # çevrimdışı arayüz testi: botun ara sıra kaybetmesi testi bozmasın
    synced = play_to_end(pg)
    st = pg.evaluate(STATE)
    check(synced, "her hamle sonunda şerit = motor imleci (uçuşlar bekleniyor)")
    check(st["won"] and "Kat 1 tamam" in pg.inner_text("#ovTitle"), "kazanma ekranı")
    check("3 · 1 · 4" in pg.inner_text("#ovMsg"), "kazanma mesajında π basamakları")
    pg.screenshot(path=SHOTS + "t4_kazanma.png")
    tw = pg.evaluate("window.__pi.progress.tower")
    check(tw.get("1", 0) >= 1, f"kule yıldızı kaydedildi ({tw})")
    check(pg.evaluate("Object.values(window.__pi.progress.stars).reduce((a,b)=>a+b,0)") == stars_before, "ana yıldızlar / güç puanı değişmedi")
    check(pg.evaluate("window.__pi.outbox().length") == out_before, "çevrimdışı / katılmamış oyuncu: kule sonucu gönderilmedi")
    check(pg.evaluate("JSON.parse(localStorage.getItem('pipuzzle_progress_v1')).tower['1']") >= 1, "ilerleme kalıcı kayıtta")
    check(pg.locator("#ovBtns .btn").count() == 3 and "Kat 2" in pg.inner_text("#ovBtns .btn:not(.ghost)"), "BOSS 14 geçili + kat 1 bitti → 'Kat 2 →' düğmesi")
    pg.locator("#ovBtns .btn").first.click(); pg.wait_for_timeout(200)
    check(pg.is_visible("#towerScreen"), "🧮 Kule düğmesi kule ekranına döner")
    check(pg.locator("#towerPath .floor.open").count() == 2 and "★" in pg.inner_text('#towerPath .floor[data-floor="1"]'), "kat 2 açıldı, kat 1 yıldızlı")
    pg.screenshot(path=SHOTS + "t5_kule_acik.png")

    print("5) Kaybetme, yeniden başlat, harita düğmesi")
    pg.locator('#towerPath .floor[data-floor="2"]').click(); pg.wait_for_timeout(300); close_cards(pg)
    check(not modal_open(pg) and pg.inner_text("#lvlV") == "Kat 2" and pg.locator("#seqStrip .d").count() == 4, "kat 2 (tanıtım tekrar yok), 4 basamak")
    pg.click("#btnRestart"); pg.wait_for_timeout(200)
    check(pg.evaluate("window.__pi.G.mode === 'tower' && window.__pi.G.floor === 2"), "↺ Yeniden kulede kalır")
    pg.evaluate("window.__pi.G.s.moves = 1")
    m = pg.evaluate("""() => { const P = window.__pi, s = P.G.s; return P.E.legalMoves(s).find(m => (P.E.previewMove(s, m).seq || 0) === 0); }""")
    pg.evaluate("m => window.__pi.doMove(m)", m); pg.wait_for_timeout(100); wait_idle(pg); pg.wait_for_timeout(200)
    check("Hamle bitti" in pg.inner_text("#ovTitle") and "/4" in pg.inner_text("#ovMsg"), "kaybetme: dizinin x/4 basamağı")
    pg.locator("#ovBtns .btn.ghost").first.click(); pg.wait_for_timeout(200)
    check(pg.is_visible("#towerScreen"), "kaybetmeden kuleye dönüş")
    pg.locator('#towerPath .floor[data-floor="2"]').click(); pg.wait_for_timeout(250)
    pg.click("#btnMap"); pg.wait_for_timeout(200)
    check(pg.is_visible("#towerScreen"), "oyun içi 🗺 düğmesi kulede kule ekranına döner")
    pg.click("#btnTowerBack"); pg.wait_for_timeout(150)
    pg.evaluate("window.__pi.startLevel(1)"); pg.wait_for_timeout(250); close_cards(pg)
    check(pg.locator("#board .numbadge").count() == 0 and pg.locator("#seqStrip").count() == 0, "ana seviyede rozet ve şerit yok")
    check("Hedef" in pg.inner_text("#goalText"), "ana seviye hedef çubuğu eski haliyle")

    print("6) Yanlış rakam: ✕ işareti, ceza yok")
    pg.evaluate("window.__pi.showTower()"); pg.wait_for_timeout(150)
    pg.locator('#towerPath .floor[data-floor="1"]').click(); pg.wait_for_timeout(250); close_cards(pg)
    # sıradaki rakam 3 değilken patlayan rakamlı taş: bir eşleşmeye rakam 9 yaz
    m = pg.evaluate("""() => { const P = window.__pi, s = P.G.s, E = P.E;
      for (const m of E.legalMoves(s)) { if (m.kind !== 'swap') continue; const pv = E.previewMove(s, m); if (pv.kind === 'match' && pv.n === 3) return m; } return null; }""")
    if m:
        pg.evaluate("() => { const g = window.__pi.G.s.grid; for (let i = 0; i < 49; i++) if (g[i] && g[i].n !== undefined) delete g[i].n; }")
        cells = pg.evaluate("""m => { const P = window.__pi, s = P.G.s, g = s.grid, tmp = g[m.a]; g[m.a] = g[m.b]; g[m.b] = tmp;
          const out = []; for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) { const i = r * 7 + c, x = g[i]; if (!x || x.t < 0) continue;
            const h = c <= 4 && [1,2].every(k => g[i+k] && g[i+k].t === x.t); const v = r <= 4 && [1,2].every(k => g[i+7*k] && g[i+7*k].t === x.t);
            if (h) out.push(i, i+1, i+2); if (v) out.push(i, i+7, i+14); }
          g[m.b] = g[m.a]; g[m.a] = tmp; return [...new Set(out)]; }""", m)
        pg.evaluate("([c, m]) => { const g = window.__pi.G.s.grid; const i = c.find(i => i !== m.a && i !== m.b && g[i].sp === 0 && !g[i].lock); if (i !== undefined) g[i].n = 9; }", [cells, m])
        placed = pg.evaluate("() => window.__pi.G.s.grid.some(x => x && x.n === 9)")
        pg.evaluate("""() => { window.__xm = 0; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('xmark')) window.__xm++; })))
          .observe(document.getElementById('boardWrap'), { childList: true }); }""")
        pg.evaluate("m => window.__pi.doMove(m)", m); pg.wait_for_timeout(100); wait_idle(pg)
        fr = pg.evaluate("() => ({ xm: window.__xm, seq: window.__pi.G.s.seqPos, popped: window.__pi.G.s.digitsPopped, moves: window.__pi.G.s.moves, max: window.__pi.G.spec.moves })")
        print("    ", fr, "yerleşti:", placed)
        check(placed and fr["xm"] >= 1, "yanlış rakamda ✕ işareti")
        check(fr["popped"] >= 1 and fr["moves"] == fr["max"] - 1, "yanlış rakam sayıldı, ceza yok (yalnızca 1 hamle)")
    else:
        check(False, "uygun 3'lü takas bulunamadı")

    print("6b) ❓ Nasıl oynanır: kurallar + güçler, Ayarlar'dan erişim")
    pg.evaluate("window.__pi.startLevel(1)"); pg.wait_for_timeout(250); close_cards(pg)
    pg.click("#btnHelp"); pg.wait_for_timeout(250)
    check("Nasıl oynanır" in pg.inner_text("#mcard h3") and pg.locator("#helpTabs [data-h='kural'].on").count() == 1, "❓ kartı Kurallar sekmesiyle açıldı")
    txt = pg.inner_text("#helpBody")
    for key in ["Hangi taş neyle", "İki özel taş", "🌈 + 🌈", "Kilitli taş", "Kaya", "Buz", "L ya da T", "Kule"]:
        check(key in txt, f"kurallarda: {key}")
    pg.screenshot(path=SHOTS + "t7_kurallar.png", full_page=True)
    pg.evaluate("document.getElementById('mcard').scrollTop = 99999"); pg.wait_for_timeout(100)
    pg.screenshot(path=SHOTS + "t7b_kurallar_alt.png")
    pg.click("#helpTabs [data-h='guc']"); pg.wait_for_timeout(150)
    check(pg.locator("#helpBody .upg").count() >= 2 and "Bu tahtadaki" in pg.inner_text("#helpTabs"), "⚡ güçler sekmesi: bu tahtanın karakterleri")
    close_cards(pg)
    pg.evaluate("window.__pi.showMap()"); pg.wait_for_timeout(150)
    pg.click("#btnSettings"); pg.wait_for_timeout(200)
    pg.click("#rulesBtn"); pg.wait_for_timeout(250)
    check(modal_open(pg) and pg.locator("#helpTabs [data-h='kural'].on").count() == 1 and "Kilitli taş" in pg.inner_text("#helpBody"), "Ayarlar → 📖 Nasıl oynanır? kuralları açar")
    close_cards(pg)

    print("7) Yeniden yükleme ve İngilizce")
    pg.reload(); pg.wait_for_timeout(400)
    check(pg.evaluate("window.__pi.progress.tower['1']") >= 1, "yeniden yüklemede kule ilerlemesi duruyor")
    ctx2 = b.new_context(locale="en-US", viewport={"width": 412, "height": 880}, device_scale_factor=2)
    en = ctx2.new_page()
    en.on("pageerror", lambda e: errors.append("EN PAGEERROR " + str(e)))
    en.goto(URL); en.wait_for_timeout(400)
    en.evaluate("Object.assign(window.__pi.progress, {seen:{welcome:1}, unlocked: 8, stars: {7: 3}})")
    check("Tower" in en.inner_text("#btnTower"), "EN: 🧮 Tower")
    en.click("#btnTower"); en.wait_for_timeout(200)
    check("Math Tower" in en.inner_text(".tower-head") and "Floor 1 · π Sequence" in en.inner_text("#towerPath"), "EN: Math Tower · Floor 1 · π Sequence")
    check("Level 14 (BOSS)" in en.inner_text('#towerPath .floor[data-floor="2"]'), "EN: kilit koşulu")
    en.locator('#towerPath .floor[data-floor="1"]').click(); en.wait_for_timeout(300)
    check("Pop the digits of π" in en.inner_text("#mcard"), "EN: tanıtım kartı")
    en.screenshot(path=SHOTS + "t6_en_tanitim.png")
    close_cards(en)
    check(en.inner_text("#lvlV") == "Floor 1", "EN: HUD Floor 1")
    ctx2.close()

    if pg.evaluate("window.__pi.ONLINE"):
        print("8) Çevrimiçi: kule sonucu sunucuda doğrulanır")
        on = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}).new_page()
        on.on("pageerror", lambda e: errors.append("ON PAGEERROR " + str(e)))
        on.goto(URL); on.wait_for_timeout(500)
        pid = "t" + str(int(time.time() * 1000)) + "kuleabcdef0123"
        on.evaluate("""pid => { const P = window.__pi; Object.assign(P.progress, { pid, name: "KuleUI", seen: { welcome: 1, tower: 1 }, unlocked: 8, stars: { 7: 3 } });
          P.settings.online = true; }""", pid)
        on.evaluate("""pid => fetch("http://127.0.0.1:8787/api/player", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: pid, name: "KuleUI" + pid.slice(-4) }) })""", pid)
        won = None
        for attempt in range(8):
            on.evaluate("window.__pi.startTower(1)"); on.wait_for_timeout(300); close_cards(on)
            with on.expect_response(lambda r: "/api/tower" in r.url and r.request.method == "POST", timeout=60000) as resp:
                play_to_end(on)
            d = resp.value.json()
            if d.get("won"): won = d; break
        check(won is not None and won.get("verified"), "kazanılan kat /api/tower ile gönderildi ve sunucuda doğrulandı")
        check(won is not None and won["stars"] == on.evaluate("window.__pi.progress.tower['1']"), "sunucunun yıldızı = istemcinin yıldızı")
        check(on.evaluate("window.__pi.outbox().length") == 0, "giden kutusu boş")
    check(not errors, "konsol/sayfa hatası yok " + (str(errors[:3]) if errors else ""))
    b.close()

print(f"\nSonuç: {ok_n}/{ok_n + len(bad)} geçti")
sys.exit(1 if bad else 0)
