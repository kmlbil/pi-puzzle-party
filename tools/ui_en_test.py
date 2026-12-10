# İngilizce arayüz testi: her ekranda Türkçe metin kalmasın + dil değiştirme
import re, sys, time
from playwright.sync_api import sync_playwright
TR = re.compile(r"[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|için|[Ss]eviye|[Hh]amle|[Pp]uan|[Gg]ünlük|[Tt]ahta|[Kk]atıl|[Aa]yarlar|[Kk]apat|[Tt]amam|[Ss]ıralama|[Tt]akma|[Ii]lerleme|[Hh]edef|[Ss]kor|[Yy]eniden|[Ss]onraki|[Dd]ene)\b")
found, errs = {}, []
def scan(pg, where):
    txt = pg.evaluate("""() => { const out=[]; const w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n; while(n=w.nextNode()){ const el=n.parentElement; if(!el||el.closest('script,style,td.n')) continue;
        const st=getComputedStyle(el); if(st.display==='none'||st.visibility==='hidden') continue;
        const t=n.textContent.trim(); if(t) out.push(t);} 
      document.querySelectorAll('input[placeholder],[title]').forEach(e=>{ if(e.placeholder) out.push(e.placeholder); if(e.title) out.push(e.title); });
      return out; }""")
    for t in txt:
        if TR.search(t) and not re.search(r"Türkçe|Dil / Language|Pi Puzzle", t): found.setdefault(t[:120], where)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(locale="en-US", viewport={"width": 412, "height": 880}); pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/"); pg.wait_for_timeout(500)
    print("LANG:", pg.evaluate("document.documentElement.lang")); scan(pg, "harita")
    def card(js, where, after=None):
        pg.evaluate(js); pg.wait_for_timeout(700)
        if after: after()
        scan(pg, where)
        k=0
        while k<8 and pg.evaluate("document.getElementById('modal').classList.contains('show')"):
            pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(200); k+=1
    pg.evaluate("void window.__pi.startLevel(1)"); pg.wait_for_timeout(500); scan(pg, "seviye1+hoşgeldin")
    pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(200); scan(pg, "seviye1 oyun")
    for lv in [3, 7, 15, 21, 35, 106, 112]:
        pg.evaluate(f"(()=>{{window.__pi.progress.seen={{}};}})()"); pg.evaluate(f"void window.__pi.startLevel({lv})"); pg.wait_for_timeout(500)
        k=0
        while k<8 and pg.evaluate("document.getElementById('modal').classList.contains('show')"):
            scan(pg, f"sv{lv} kartları"); pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(200); k+=1
        scan(pg, f"sv{lv}")
    pg.click("#btnHelp"); pg.wait_for_timeout(300); scan(pg, "yardım"); pg.locator("#mcard .mbtns .btn").first.click()
    pg.evaluate("window.__pi.showMap()"); pg.wait_for_timeout(300); scan(pg, "harita2")
    card("document.getElementById('btnUpg').click()", "güçler")
    card("document.getElementById('btnSettings').click()", "ayarlar")
    card("void window.__pi.weeklyCard()", "haftalık kart")
    card("void window.__pi.askJoin()", "katılım")
    card("document.getElementById('installBtn').click()", "yükle")
    for tab in ["genel","gunluk","hafta","grup","rozet","zor"]:
        pg.evaluate(f"void window.__pi.openBoard('{tab}')"); pg.wait_for_timeout(900); scan(pg, "sıralama:"+tab)
        pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(200)
    pg.evaluate("void window.__pi.startDaily()"); pg.wait_for_timeout(400)
    k=0
    while k<5 and pg.evaluate("document.getElementById('modal').classList.contains('show')"):
        scan(pg,"günlük kart"); pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(200); k+=1
    scan(pg, "günlük oyun")
    pg.evaluate("void window.__pi.startWeekly(0)"); pg.wait_for_timeout(400)
    k=0
    while k<5 and pg.evaluate("document.getElementById('modal').classList.contains('show')"):
        scan(pg,"haftalık kart2"); pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(200); k+=1
    pg.screenshot(path="/tmp/pi_shots/70_en_oyun.png")
    pg.evaluate("window.__pi.showMap()"); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/pi_shots/71_en_harita.png")
    b.close()
# Dil değiştirme: Ayarlar → Türkçe → sayfa Türkçe açılır, tercih kalıcı
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(locale="en-US")
    pg.goto("http://localhost:8765/"); pg.wait_for_timeout(400)
    en_btn = pg.inner_text("#btnSettings")
    pg.click("#btnSettings"); pg.wait_for_timeout(200)
    with pg.expect_navigation(): pg.click("[data-lang='tr']")
    pg.wait_for_timeout(400); tr_btn = pg.inner_text("#btnSettings")
    pg.reload(); pg.wait_for_timeout(300); kept = pg.evaluate("document.documentElement.lang")
    pg.click("#btnSettings"); pg.wait_for_timeout(200)
    with pg.expect_navigation(): pg.click("[data-lang='en']")
    pg.wait_for_timeout(300); back = pg.inner_text("#btnSettings")
    b.close()
print("Sayfa hataları:", errs or "yok")
for t, w in found.items(): print(f"  ✗ Türkçe kaldı [{w}] {t}")
ok = [len(found) == 0, en_btn == "⚙️ Settings", tr_btn == "⚙️ Ayarlar", kept == "tr", back == "⚙️ Settings", not errs]
print(f"  {'✓' if ok[0] else '✗'} İngilizce arayüzde Türkçe metin kalmadı (harita, 8 seviye kartı, yardım, güçler, ayarlar, turnuva, katılım, yükleme, 6 sıralama sekmesi, günlük, haftalık)")
print(f"  {'✓' if all(ok[1:5]) else '✗'} dil değiştirme: {en_btn} → {tr_btn} (kalıcı: {kept}) → {back}")
print(f"Sonuç: {sum(ok)}/{len(ok)} geçti"); sys.exit(0 if all(ok) else 1)
