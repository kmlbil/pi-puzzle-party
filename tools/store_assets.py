# Google Play mağaza görselleri: 1080×1920 ekran görüntüleri (tr + en, başlıklı), 1024×500 tanıtım görseli, 512×512 simge.
# Oyun :8765'te sunuluyor olmalı (API kapalı derleme yeterli).
import base64, json, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "store")
URL = "http://localhost:8765/"
SPR = json.load(open(os.path.join(ROOT, "src", "sprites.json")))
CAP = {
  "tr": [("Diz, patlat, yüksel!", "10 π karakteri, 112 seviye, 16 durak"),
         ("Her karakterin süper gücü var", "4'lü eşleştir, özel taşı patlat"),
         ("Aşağıdan yukarı tırman", "16 durak, BOSS'lar ve Yokluk Kapısı"),
         ("Güçlerini yükselt", "Yıldız topla, karakterlerini güçlendir"),
         ("Haftalık turnuva", "Herkes aynı 7 tahtayla yarışır")],
  "en": [("Match, blast, climb!", "10 π characters, 112 levels, 16 stops"),
         ("Every character has a superpower", "Match 4 to create a special tile"),
         ("Climb from the bottom up", "16 stops, BOSS levels and the final gate"),
         ("Upgrade your powers", "Earn stars, make your characters stronger"),
         ("Weekly tournament", "Everyone competes on the same 7 boards")]}
PLAY = """async (n) => { const P = window.__pi, E = P.E; for (let k = 0; k < n && P.G.s.moves > 0 && !E.isWon(P.G.s); k++) {
  while (P.busy) await new Promise(r => setTimeout(r, 30)); let best = null, bv = -1;
  for (const m of E.legalMoves(P.G.s)) { const pv = E.previewMove(P.G.s, m); const v = pv.n * 10 + pv.c4 * 400 + pv.c5 * 300 - (m.kind === 'tap' ? 500 : 0);
    if (v > bv) { bv = v; best = m; } } await P.doMove(best); }
  while (P.busy) await new Promise(r => setTimeout(r, 30)); }"""

def close_cards(pg):
    for _ in range(10):
        if not pg.evaluate("document.getElementById('modal').classList.contains('show')"): break
        pg.locator("#mcard .mbtns .btn").last.click(); pg.wait_for_timeout(150)

def raw_shots(b, lang):
    ctx = b.new_context(locale="tr-TR" if lang == "tr" else "en-US", viewport={"width": 405, "height": 720}, device_scale_factor=8/3)
    ctx.add_init_script("""localStorage.setItem('pipuzzle_settings_v1', JSON.stringify({sfx:false,music:false,vibe:false,online:false,lang:'%s'}));
      const st = {}; for (let l = 1; l <= 37; l++) st[l] = l %% 5 === 0 ? 2 : 3;
      localStorage.setItem('pipuzzle_progress_v1', JSON.stringify({unlocked:38, stars:st, spent:20, upg:{0:2,1:2,4:3,5:2}, seen:{welcome:1,collect:1,ice:1,lock:1,stone:1,combo:1,daily:1,weekly:1,
        rule_Kaya:1, char6:1, char7:1, upg5:1, upg11:1}, daily:{}, weekly:{}}));""" % lang)
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(600)
    shots = []
    # 1) oyun: kalabalık bir seviye, birkaç hamle sonra özel taşlar tahtada
    pg.evaluate("void window.__pi.startLevel(30)"); pg.wait_for_timeout(500); close_cards(pg)
    pg.evaluate(PLAY, 4); pg.wait_for_timeout(300)
    shots.append(pg.screenshot())
    # 2) özel güç anı: bir özel taşa dokun, patlamanın ortasında çek
    sp = pg.evaluate("window.__pi.G.s.grid.findIndex(x => x && x.sp === 1)")
    if sp >= 0:
        pg.evaluate(f"void window.__pi.doMove({{kind:'tap', i:{sp}}})"); pg.wait_for_timeout(380)
    else:
        pg.evaluate(PLAY, 1); pg.wait_for_timeout(200)
    shots.append(pg.screenshot())
    pg.wait_for_timeout(1500)
    # 3) harita (durak başlıkları görünsün)
    pg.evaluate("window.__pi.showMap()"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('.node.current').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    shots.append(pg.screenshot())
    # 4) güçler
    pg.click("#btnUpg"); pg.wait_for_timeout(500); shots.append(pg.screenshot()); close_cards(pg)
    # 5) haftalık turnuva kartı (kendi skorlarıyla)
    pg.evaluate("""(()=>{ const wk = window.__pi.LG.weekKey(new Date()); const P = window.__pi.progress; P.weekly = {[wk]:[4120,2215,2890,1985,0,0,0]};
       localStorage.setItem('pipuzzle_progress_v1', JSON.stringify(P)); })()""")
    pg.evaluate("void window.__pi.weeklyCard()"); pg.wait_for_timeout(500); shots.append(pg.screenshot())
    ctx.close()
    return shots

def framed(b, png, title, sub, k):
    data = base64.b64encode(png).decode()
    html = f"""<html><body style="margin:0;width:1080px;height:1920px;overflow:hidden;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;
      background:radial-gradient(120% 90% at 50% 0%,#4b2b86,#160c2b);color:#fff;display:flex;flex-direction:column;align-items:center">
      <div style="margin-top:96px;font-size:76px;font-weight:900;text-align:center;line-height:1.1;padding:0 50px;color:#feca57">{title}</div>
      <div style="margin-top:22px;font-size:42px;font-weight:600;color:#d9d1f2;text-align:center;padding:0 60px">{sub}</div>
      <img src="data:image/png;base64,{data}" style="margin-top:70px;width:820px;border-radius:44px;box-shadow:0 30px 80px rgba(0,0,0,.55);border:6px solid rgba(255,255,255,.14)">
      </body></html>"""
    pg = b.new_page(viewport={"width": 1080, "height": 1920}); pg.set_content(html); pg.wait_for_timeout(300)
    out = pg.screenshot(); pg.close(); return out

def feature(b, lang):
    imgs = "".join(f'<img src="{SPR[str(t)]}" style="width:132px;height:132px;margin:0 -10px;filter:drop-shadow(0 12px 18px rgba(0,0,0,.45));transform:translateY({[0,-18,6,-10,4,-6][i]}px) rotate({[-8,5,-3,7,-6,4][i]}deg)">' for i, t in enumerate([1, 4, 0, 5, 9, 7]))
    tag = "π karakterli eşleştir-3 macerası" if lang == "tr" else "A match-3 adventure with π characters"
    html = f"""<html><body style="margin:0;width:1024px;height:500px;overflow:hidden;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;
      background:radial-gradient(120% 140% at 30% 0%,#5a33a0,#140b28);color:#fff">
      <div style="position:absolute;left:56px;top:92px;font-size:88px;font-weight:900;color:#feca57;line-height:1">Pi Puzzle<br>Party</div>
      <div style="position:absolute;left:60px;top:300px;font-size:30px;font-weight:600;color:#e5ddff;width:440px">{tag}</div>
      <div style="position:absolute;left:500px;top:120px;display:flex;flex-wrap:wrap;width:480px;justify-content:center">{imgs}</div>
      <div style="position:absolute;right:40px;bottom:26px;font-size:120px;font-weight:900;color:rgba(255,255,255,.07)">π</div>
      </body></html>"""
    pg = b.new_page(viewport={"width": 1024, "height": 500}); pg.set_content(html); pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(OUT, f"feature-graphic-{lang}.png")); pg.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ["tr", "en"]:
        shots = raw_shots(b, lang)
        for k, (png, (title, sub)) in enumerate(zip(shots, CAP[lang])):
            open(os.path.join(OUT, "screenshots", f"{lang}-{k + 1}.png"), "wb").write(framed(b, png, title, sub, k))
        feature(b, lang)
    b.close()
import shutil; shutil.copy(os.path.join(ROOT, "icons", "icon-512.png"), os.path.join(OUT, "icon-512.png"))
print("hazır:", sorted(os.listdir(OUT)), sorted(os.listdir(os.path.join(OUT, "screenshots"))))
