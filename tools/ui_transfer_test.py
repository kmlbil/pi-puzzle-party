# Aktarım kodu (iki ayrı "telefon") + takma ad önerileri — uçtan uca
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright
URL, API = "http://localhost:8765/", "http://127.0.0.1:8787"
res, errs = [], []
def check(c, n): res.append(bool(c)); print(("  ✓ " if c else "  ✗ ") + n, flush=True)
def wait(pg, js, t=12):
    end = time.time() + t
    while time.time() < end:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    return False
def btn(pg, text): pg.locator("#mcard .mbtns .btn", has_text=text).click()
with sync_playwright() as p:
    b = p.chromium.launch()
    old = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}); A = old.new_page()
    A.on("pageerror", lambda e: errs.append("A " + str(e)))
    A.goto(URL); A.wait_for_timeout(400)
    print("1) Takma ad önerileri")
    A.evaluate("void window.__pi.askJoin()")
    check(wait(A, "document.querySelectorAll('#nickSug [data-sug]').length >= 3"), "katılım kartında öneriler: " + " · ".join(A.locator("#nickSug [data-sug]").all_inner_texts()))
    first = A.locator("#nickSug [data-sug]").first.inner_text()
    A.click("#nickSug [data-reroll]"); A.wait_for_timeout(800)
    check(wait(A, "document.querySelectorAll('#nickSug [data-sug]').length >= 3"), "🎲 yeni öneriler getirdi")
    sug = A.locator("#nickSug [data-sug]").first.inner_text()
    A.locator("#nickSug [data-sug]").first.click()
    check(A.input_value("#nickIn") == sug, f"öneriye dokununca kutuya yazıldı: {sug}")
    A.screenshot(path="/tmp/pi_shots/60_ad_onerisi.png")
    btn(A, "Katıl")
    check(wait(A, "window.__pi.settings.online === true"), "önerilen adla katıldı")
    # eski telefonda ilerleme yap
    A.evaluate("(()=>{const P=window.__pi.progress;P.unlocked=17;P.stars={1:3,2:3,3:2,4:1};P.upg={0:2};P.spent=5;localStorage.setItem('pipuzzle_progress_v1',JSON.stringify(P));})()")
    A.reload(); A.wait_for_timeout(500)
    pid_old = A.evaluate("window.__pi.progress.pid")
    print("2) Eski telefonda kod oluştur")
    A.click("#btnSettings"); A.wait_for_timeout(200); A.click("#xferOutBtn")
    check(wait(A, "/[A-Z2-9]{4}-[A-Z2-9]{4}/.test(document.getElementById('mcard').innerText)"), "kod gösterildi")
    import re
    code = re.search(r"[A-Z2-9]{4}-[A-Z2-9]{4}", A.inner_text("#mcard")).group(0)
    A.screenshot(path="/tmp/pi_shots/61_aktarim_kodu.png")
    print("3) Yeni telefonda kodla al")
    new = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}); B = new.new_page()
    B.on("pageerror", lambda e: errs.append("B " + str(e)))
    B.goto(URL); B.wait_for_timeout(400)
    check(B.evaluate("window.__pi.progress.pid") != pid_old and B.evaluate("window.__pi.progress.unlocked") == 1, "yeni telefon: sıfır ilerleme, farklı kimlik")
    B.click("#btnSettings"); B.wait_for_timeout(200); B.click("#xferInBtn"); B.wait_for_timeout(200)
    B.fill("#xferIn", "ZZZZ-ZZZZ"); btn(B, "Devam")
    check(wait(B, "document.getElementById('xferErr').innerText.includes('bulunamadı')"), "yanlış kod: açık hata mesajı")
    B.fill("#xferIn", code.lower()); btn(B, "Devam")
    check(wait(B, "document.getElementById('mcard').innerText.includes('İlerlemeyi al?')"), "özet kartı (küçük harfle yazılan kod da olur)")
    t = B.inner_text("#mcard")
    check("17" in t and "9★" in t and sug in t, "özet: seviye 17, 9★, takma ad")
    B.screenshot(path="/tmp/pi_shots/62_aktarim_onay.png")
    btn(B, "Al")
    check(wait(B, "window.__pi.progress.unlocked === 17"), "ilerleme taşındı")
    check(B.evaluate("window.__pi.progress.pid") == pid_old and B.evaluate("window.__pi.progress.name") == sug and B.evaluate("window.__pi.settings.online") is True, "kimlik + takma ad + çevrimiçi ayar taşındı")
    B.reload(); B.wait_for_timeout(400)
    check(B.evaluate("window.__pi.progress.unlocked") == 17 and B.evaluate("window.__pi.progress.upg[0]") == 2, "yeniden açınca kalıcı (güçler dahil)")
    B.click("#btnBoard"); B.wait_for_timeout(200); B.click("[data-tab='rozet']")
    check(wait(B, "document.querySelectorAll('#lbBody .bgrid > div').length === 6"), "yeni telefonda çevrimiçi özellikler çalışıyor")
    B.locator("#mcard .mbtns .btn").last.click()
    print("4) Kod tek kullanımlık")
    C = b.new_context(locale="tr-TR", ).new_page(); C.goto(URL); C.wait_for_timeout(300)
    C.click("#btnSettings"); C.wait_for_timeout(200); C.click("#xferInBtn"); C.wait_for_timeout(200)
    C.fill("#xferIn", code); btn(C, "Devam")
    check(wait(C, "document.getElementById('xferErr').innerText.includes('bulunamadı')"), "aynı kod ikinci telefonda reddedildi")
    b.close()
print("Hatalar:", errs or "yok"); ok = sum(res); print(f"Sonuç: {ok}/{len(res)} geçti")
sys.exit(0 if ok == len(res) and not errs else 1)
