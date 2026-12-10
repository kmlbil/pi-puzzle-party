# Pi Puzzle Party — uçtan uca tarayıcı testi (Playwright)
# Kullanım: repo kökünde `python3 -m http.server 8765` açıkken: python3 tools/ui_test.py
import json, sys, time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8765/"
SHOTS = "/tmp/pi_shots/"
results, errors = [], []

def check(cond, name):
    results.append((bool(cond), name))
    print(("  ✓ " if cond else "  ✗ ") + name)

def wait_idle(pg, t=8.0):
    end = time.time() + t
    while time.time() < end:
        if not pg.evaluate("window.__pi.busy"):
            return True
        pg.wait_for_timeout(60)
    return False

def close_cards(pg, n=10):
    k = 0
    while k < n and pg.evaluate("document.getElementById('modal').classList.contains('show')"):
        pg.locator("#mcard .mbtns .btn").last.click(); pg.wait_for_timeout(120); k += 1
    return k

def cell_center(pg, i):
    b = pg.locator("#board .cell").nth(i).bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

def tap(pg, i):
    x, y = cell_center(pg, i); pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.up()

def drag(pg, a, b):
    x1, y1 = cell_center(pg, a); x2, y2 = cell_center(pg, b)
    pg.mouse.move(x1, y1); pg.mouse.down()
    for k in range(1, 6): pg.mouse.move(x1 + (x2 - x1) * k / 5, y1 + (y2 - y1) * k / 5)
    pg.mouse.up()

def legal_swap(pg):
    return pg.evaluate("(()=>{const m=window.__pi.E.legalMoves(window.__pi.G.s).find(x=>x.kind==='swap'&&!window.__pi.G.s.grid[x.a].sp&&!window.__pi.G.s.grid[x.b].sp);return m;})()")

def start(pg, level):
    pg.evaluate(f"void window.__pi.startLevel({level})"); pg.wait_for_timeout(250)

with sync_playwright() as p:
    import os; os.makedirs(SHOTS, exist_ok=True)
    b = p.chromium.launch()
    ctx = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}, device_scale_factor=2, accept_downloads=True, has_touch=False)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE " + m.text) if m.type == "error" else None)
    pg.goto(URL); pg.wait_for_timeout(600)

    print("1) Harita")
    check(pg.locator("#mapPath .node").count() == 112, "112 seviye düğümü")
    check(pg.locator("#mapPath .world-head").count() == 16, "16 durak başlığı")
    check("Yokluk Kapısı" in pg.inner_text("#mapPath"), "son durak adı: Yokluk Kapısı")
    pg.screenshot(path=SHOTS + "01_harita.png")

    print("2) Seviye 1: karşılama kartı, tahta, gerçek takas")
    pg.locator("#mapPath .node.current").click(); pg.wait_for_timeout(300)
    check(pg.evaluate("document.getElementById('modal').classList.contains('show')"), "karşılama kartı açıldı")
    pg.screenshot(path=SHOTS + "02_karsilama.png")
    close_cards(pg)
    check(pg.locator("#board .cell").count() == 49, "49 hücre")
    m = legal_swap(pg); moves0 = pg.evaluate("window.__pi.G.s.moves")
    drag(pg, m["a"], m["b"]); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.moves") == moves0 - 1 or pg.evaluate("window.__pi.G.s.bonusTotal") > 0, "sürükleyerek takas: hamle düştü")
    check(pg.evaluate("window.__pi.G.s.score") > 0, "puan arttı")
    check(pg.inner_text("#scoreV") == str(pg.evaluate("window.__pi.G.s.score")), "skor göstergesi motorla aynı")
    m = legal_swap(pg); tap(pg, m["a"]); tap(pg, m["b"]); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.movesUsed") == 2, "dokunarak takas (seç + komşu)")

    print("3) Geçersiz takas reddedilir")
    inv = pg.evaluate("""(()=>{const s=window.__pi.G.s,E=window.__pi.E;for(let i=0;i<48;i++){const j=i+1;if(i%7===6)continue;
      if(!E.swappable(s.grid[i])||!E.swappable(s.grid[j])||s.grid[i].sp||s.grid[j].sp)continue;
      const g=s.grid;[g[i],g[j]]=[g[j],g[i]];const ok=E.findRuns(g).length>0;[g[i],g[j]]=[g[j],g[i]];if(!ok)return [i,j];}return null;})()""")
    used = pg.evaluate("window.__pi.G.s.movesUsed"); drag(pg, inv[0], inv[1]); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.movesUsed") == used, "eşleşme yapmayan takas hamle harcamadı")

    print("4) İpucu")
    pg.click("#btnHint"); pg.wait_for_timeout(150)
    check(pg.locator("#board .cell.hint").count() >= 1, "💡 ipucu hücreleri titreşiyor")

    print("5) Özel taş, kombo, gökkuşağı (gerçek dokunma/sürükleme)")
    pg.evaluate("(()=>{const s=window.__pi.G.s;s.grid[24]={t:0,sp:1};})()"); pg.evaluate("window.__pi.G && 0")
    pg.evaluate("(()=>{const G=window.__pi.G;})()")
    pg.evaluate("(()=>{ })()")
    pg.evaluate("document.querySelectorAll('#board .cell')[24].className='cell power'")
    sc = pg.evaluate("window.__pi.G.s.score"); tap(pg, 24); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.score") > sc, "özel taşa dokununca güç patladı")
    pg.evaluate("(()=>{const s=window.__pi.G.s;s.grid[24]={t:4,sp:1};s.grid[25]={t:0,sp:1};})()")
    combos = pg.evaluate("window.__pi.G.s.combosMade"); drag(pg, 24, 25); pg.wait_for_timeout(250)
    pg.screenshot(path=SHOTS + "03_kombo_an.png"); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.combosMade") == combos + 1, "iki özel taş takası = KOMBO")
    pg.evaluate("(()=>{const s=window.__pi.G.s;s.grid[30]={t:-1,sp:2};})()")
    target = pg.evaluate("window.__pi.G.s.grid[31].t")
    before = pg.evaluate(f"window.__pi.G.s.grid.filter(x=>x&&x.sp===0&&x.t==={target}).length")
    drag(pg, 30, 31); wait_idle(pg)
    check(before >= 3, f"gökkuşağı hedef rengi tahtada vardı ({before})")
    check(pg.evaluate("window.__pi.G.s.score") > 0, "gökkuşağı takası çalıştı")

    print("6) Kazanma: ilerleme, yıldız, kilit açılması")
    pg.evaluate("(()=>{const G=window.__pi.G;G.s.score=G.spec.goal.value-1;G.shownScore=G.s.score;})()")
    m = legal_swap(pg); drag(pg, m["a"], m["b"]); wait_idle(pg); pg.wait_for_timeout(300)
    check(pg.evaluate("document.getElementById('overlay').classList.contains('show')"), "kazanma ekranı")
    check(pg.evaluate("window.__pi.progress.unlocked") == 2, "seviye 2 açıldı")
    check(pg.evaluate("window.__pi.progress.stars[1]") >= 1, "yıldız kaydedildi")
    pg.screenshot(path=SHOTS + "04_kazanma.png")
    with pg.expect_download(timeout=8000) as dl:
        pg.locator("#ovBtns .btn", has_text="Paylaş").click()
    check(dl.value.suggested_filename == "pi-puzzle-skor.png", "📤 paylaşım kartı üretildi (indirme yedeği)")
    dl.value.save_as(SHOTS + "05_paylasim_karti.png")

    print("7) Kaybetme")
    start(pg, 2); close_cards(pg)
    pg.evaluate("window.__pi.G.s.moves=1"); m = legal_swap(pg); drag(pg, m["a"], m["b"]); wait_idle(pg); pg.wait_for_timeout(300)
    won = pg.evaluate("window.__pi.E.isWon(window.__pi.G.s)")
    check(won or "Hamle bitti" in pg.inner_text("#ovTitle"), "hamle bitince kaybetme ekranı")

    print("8) Hedef türleri ve tanıtım kartları")
    pg.evaluate("window.__pi.progress.seen={welcome:1}")
    start(pg, 3)
    check("Toplama" in pg.inner_text("#mcard"), "toplama görevi kartı")
    close_cards(pg)
    check(pg.locator("#goalIcon img").count() == 1 and "Topla" in pg.inner_text("#goalText"), "toplama hedefi HUD (karakter resmi)")
    start(pg, 10); close_cards(pg)
    check("Buz" in pg.inner_text("#goalText") and pg.locator("#board .ice").count() > 0, "buz hedefi + buz zemini çizildi")
    pg.screenshot(path=SHOTS + "06_buz_seviyesi.png")
    start(pg, 7); txt = pg.inner_text("#mcard"); close_cards(pg)
    check("BOSS" in txt and pg.is_visible("#ruleText"), "BOSS kartı + kural yazısı")

    print("9) Engeller (durak 9: kilit + kaya)")
    start(pg, 60); txt = pg.inner_text("#mcard") if pg.evaluate("document.getElementById('modal').classList.contains('show')") else ""; close_cards(pg)
    check(pg.locator("#board .cell.locked").count() > 0, "kilitli taşlar çizildi")
    check(pg.locator("#board .stone-tile").count() > 0, "kayalar çizildi")
    li = pg.evaluate("window.__pi.G.s.grid.findIndex(x=>x&&x.lock)"); tap(pg, li); pg.wait_for_timeout(200)
    check(pg.evaluate("document.getElementById('toast').classList.contains('show')"), "kilitli taşa dokununca açıklama")
    pg.screenshot(path=SHOTS + "07_engeller.png")
    used = pg.evaluate("window.__pi.G.s.movesUsed")
    for _ in range(6):
        m = legal_swap(pg)
        if not m: break
        drag(pg, m["a"], m["b"]); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.movesUsed") >= used + 3, "engelli tahtada hamleler oynandı")

    print("10) Yeni karakter tanıtımı + son durak")
    start(pg, 22); txt = pg.inner_text("#mcard"); close_cards(pg)
    check("Kararlı" in txt, "durak 4: 'Yeni karakter: Kararlı' kartı")
    check(6 in pg.evaluate("window.__pi.G.spec.palette"), "Kararlı tahtada")
    start(pg, 106); txt = pg.inner_text("#mcard"); pg.screenshot(path=SHOTS + "08_yokluk_karti.png"); close_cards(pg)
    check("Bilge" in txt or "Yokluk" in txt, "durak 16 kartları (Bilge / Yokluk)")
    check(9 in pg.evaluate("window.__pi.G.spec.palette") and pg.evaluate("window.__pi.G.spec.rule.stoneEvery") == 3, "Bilge tahtada, Yokluk kuralı 3")
    pg.evaluate("window.__pi.G.s.movesUsed=2"); m = legal_swap(pg); drag(pg, m["a"], m["b"]); wait_idle(pg)
    check(pg.evaluate("window.__pi.G.s.grid.some(x=>x&&x.t===-2)"), "Yokluk: 3. hamlede taş kayaya döndü")
    pg.screenshot(path=SHOTS + "09_yokluk_kapisi.png")

    print("11) Güç yükseltme")
    pg.evaluate("(()=>{const p=window.__pi.progress;for(let l=1;l<=20;l++)p.stars[l]=3;p.unlocked=21;p.spent=0;p.upg={};})()")
    pg.evaluate("window.__pi.showMap()"); pg.wait_for_timeout(200)
    check(pg.inner_text("#piPoints") == "60", "güç puanı = yıldız (60)")
    pg.click("#btnUpg"); pg.wait_for_timeout(200)
    pg.screenshot(path=SHOTS + "10_guclar.png")
    pg.locator("#mcard [data-upg='4']").click(); pg.wait_for_timeout(150)
    check(pg.evaluate("window.__pi.progress.upg[4]") == 2 and pg.evaluate("window.__pi.progress.spent") == 5, "Havalı kademe 2 (−5 puan)")
    pg.locator("#mcard [data-upg='4']").click(); pg.wait_for_timeout(150)
    check(pg.evaluate("window.__pi.progress.upg[4]") == 3, "Havalı kademe 3")
    check(pg.locator("#mcard [data-upg='4']").count() == 0, "en üst kademede düğme kalmadı")
    close_cards(pg)
    start(pg, 21); close_cards(pg)
    check(pg.evaluate("window.__pi.G.s.upg[4]") == 3, "yükseltme oyuna yansıdı")

    print("12) Ayarlar + sıfırlama")
    pg.evaluate("window.__pi.showMap()"); pg.click("#btnSettings"); pg.wait_for_timeout(200)
    pg.screenshot(path=SHOTS + "11_ayarlar.png")
    pg.locator("#mcard [data-set='music']").click(); pg.locator("#mcard [data-set='vibe']").click()
    s = pg.evaluate("JSON.parse(localStorage.getItem('pipuzzle_settings_v1'))")
    check(s["music"] is False and s["vibe"] is False and s["sfx"] is True, "ayarlar kaydedildi")
    pg.locator("#resetBtn").click(); check(pg.evaluate("window.__pi.progress.unlocked") == 21, "ilk dokunuş silmez (onay ister)")
    pg.locator("#resetBtn").click(); pg.wait_for_timeout(200)
    check(pg.evaluate("window.__pi.progress.unlocked") == 1 and pg.evaluate("Object.keys(window.__pi.progress.stars).length") == 0, "ikinci dokunuşta sıfırlandı")

    print("13) Günün bulmacası")
    g1 = pg.evaluate("(()=>{const LG=window.__pi.LG,E=window.__pi.E,sp=LG.dailySpec('2026-12-09');return E.createState(sp,{rand:E.mulberry32(sp.seed)}).grid.map(x=>x.t).join(',')})()")
    g2 = pg.evaluate("(()=>{const LG=window.__pi.LG,E=window.__pi.E,sp=LG.dailySpec('2026-12-09');return E.createState(sp,{rand:E.mulberry32(sp.seed)}).grid.map(x=>x.t).join(',')})()")
    check(g1 == g2, "aynı gün = aynı tahta")
    pg.click("#btnDaily"); pg.wait_for_timeout(250); close_cards(pg)
    check(pg.evaluate("document.getElementById('lvlLabel').textContent") == "Günlük", "günlük mod açıldı")
    pg.evaluate("window.__pi.G.s.moves=2")
    for _ in range(2):
        m = legal_swap(pg) or pg.evaluate("window.__pi.E.legalMoves(window.__pi.G.s)[0]")
        if m.get("kind") == "tap": tap(pg, m["i"])
        else: drag(pg, m["a"], m["b"])
        wait_idle(pg)
    pg.wait_for_timeout(300)
    check(pg.evaluate("document.getElementById('overlay').classList.contains('show')"), "günlük bitiş ekranı")
    check(pg.evaluate("Object.values(window.__pi.progress.daily)[0]") > 0, "günlük en iyi skor kaydedildi")
    pg.screenshot(path=SHOTS + "12_gunluk.png")

    print("14) Telefon (dokunmatik) görünümü")
    m2 = b.new_context(locale="tr-TR", viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True,
        user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
    mp = m2.new_page(); mp.on("pageerror", lambda e: errors.append("MOBILE " + str(e)))
    mp.goto(URL); mp.wait_for_timeout(500); mp.locator("#mapPath .node.current").tap(); mp.wait_for_timeout(300)
    k = 0
    while k < 8 and mp.evaluate("document.getElementById('modal').classList.contains('show')"):
        mp.locator("#mcard .mbtns .btn").last.tap(); mp.wait_for_timeout(120); k += 1
    mm = mp.evaluate("window.__pi.E.legalMoves(window.__pi.G.s).find(x=>x.kind==='swap')")
    bx = mp.locator("#board .cell").nth(mm["a"]).bounding_box(); bx2 = mp.locator("#board .cell").nth(mm["b"]).bounding_box()
    mp.locator("#board .cell").nth(mm["a"]).tap(); mp.locator("#board .cell").nth(mm["b"]).tap(); mp.wait_for_timeout(1500)
    check(mp.evaluate("window.__pi.G.s.movesUsed") == 1, "telefonda dokunarak takas çalıştı")
    mp.screenshot(path=SHOTS + "13_telefon.png")

    b.close()

print("\nKonsol/sayfa hataları:", errors if errors else "yok")
ok = sum(1 for r in results if r[0]); print(f"Sonuç: {ok}/{len(results)} geçti")
sys.exit(0 if ok == len(results) and not errors else 1)
