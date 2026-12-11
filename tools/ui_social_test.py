# Haftalık turnuva, birincinin oyununu izle, arkadaş grupları ve rozetler — uçtan uca tarayıcı testi
# Gerekenler: yerel worker (:8787, .dev.vars), oyun PI_API_URL=http://127.0.0.1:8787 ile derlenmiş ve :8765'te sunuluyor.
import json, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

URL, API = "http://localhost:8765/", "http://127.0.0.1:8787"
WRANGLER = "/home/claude/wrtool/node_modules/.bin/wrangler"
res, errs = [], []
def check(c, n): res.append(bool(c)); print(("  ✓ " if c else "  ✗ ") + n, flush=True)
def get(path): return json.loads(urllib.request.urlopen(API + path).read())
def post(path, body, ip="10.7.7.7"):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", "CF-Connecting-IP": ip})
    try: return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())
def node(js): return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
def sql(q): subprocess.run([WRANGLER, "d1", "execute", "pi-puzzle-db", "--local", "--command", q], capture_output=True, check=True, env={"CI": "1", "WRANGLER_SEND_METRICS": "false", "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/root"})
def wait(pg, js, t=15):
    end = time.time() + t
    while time.time() < end:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    return False
def modal_open(pg): return pg.evaluate("document.getElementById('modal').classList.contains('show')")
def close_cards(pg):
    k = 0
    while k < 10 and modal_open(pg): pg.locator("#mcard .mbtns .btn").first.click(); pg.wait_for_timeout(150); k += 1
def join(pg, name):
    pg.evaluate("void window.__pi.askJoin()"); pg.wait_for_timeout(250)
    pg.fill("#nickIn", name); pg.locator("#mcard .mbtns .btn").last.click()
    return wait(pg, "window.__pi.settings.online === true", 8)

PLAY = """async (maxMoves) => {
  const P = window.__pi, E = P.E; let n = 0;
  while (P.G.s.moves > 0 && !(P.G.mode === 'level' && E.isWon(P.G.s)) && n < maxMoves) {
    while (P.busy) await new Promise(r => setTimeout(r, 30));
    const s = P.G.s; let best = null, bv = -1;
    for (const m of E.legalMoves(s)) { const pv = E.previewMove(s, m);
      const v = pv.n * (pv.kind === 'match' ? 10 : pv.kind === 'combo' ? 20 : 15) + pv.c4 * 90 + pv.c5 * 220 + pv.bonus * 120 + pv.low * 1.5;
      if (v > bv) { bv = v; best = m; } }
    await P.doMove(best); n++;
  }
  while (P.busy) await new Promise(r => setTimeout(r, 30));
  return { score: P.G.s.score, moves: P.G.moves.length };
}"""

day = time.strftime("%Y-%m-%d")             # oyun yerel tarihi kullanır; sunucu ±1 gün kabul eder
# Rakip oyuncu: günlükte yüksek skor (izlenecek oyun)
other = node(f"""
const E=require('./src/engine.js'),LG=require('./src/levelgen.js'),S=require('./tools/sim.js');
const sp=LG.dailySpec('{day}');let best=null;
for(let k=0;k<200;k++){{const s=E.createState(sp,{{rand:E.mulberry32(sp.seed)}}),r=E.mulberry32(k+77),mv=[];
 while(s.moves>0){{const m=S.chooseMove(s,'greedy',r);if(!m)break;E.applyMove(s,m,false);mv.push(m);}}
 if(!best||s.score>best.score)best={{score:s.score,moves:mv}};}}
console.log(JSON.stringify(best));""")
RIVAL = "bbbbbbbb-0000-4000-8000-00000000000a"
post("/api/player", {"id": RIVAL, "name": "Usta Rakip"})
check(post("/api/daily", {"id": RIVAL, "day": day, "moves": other["moves"]}).get("ok"), f"rakip günlükte {other['score']} puan yaptı")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880}, device_scale_factor=2)
    ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin="http://localhost:8765")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERROR " + str(e)))
    pg.on("console", lambda m: errs.append("CONSOLE " + m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(500)
    check(join(pg, "Kemal"), "Kemal sıralamaya katıldı")
    pid = pg.evaluate("window.__pi.progress.pid")

    print("1) Haftalık turnuva")
    check(pg.is_visible("#btnWeekly"), "haritada 🏁 Hafta düğmesi")
    pg.click("#btnWeekly"); pg.wait_for_timeout(300)
    check(pg.locator("#mcard [data-wb]").count() == 8 and "sıfırlanmaya" in pg.inner_text("#mcard"), "turnuva kartı: 7 tahta + toplam, geri sayım")
    pg.screenshot(path="/tmp/pi_shots/50_haftalik_kart.png")
    pg.click("#mcard [data-wb='0']"); pg.wait_for_timeout(400); close_cards(pg)
    check(pg.evaluate("window.__pi.G.mode") == "weekly" and pg.inner_text("#lvlV") == "T1", "1. tahta açıldı (20 hamle)")
    r = pg.evaluate(PLAY, 40)
    check(wait(pg, "document.getElementById('overlay').classList.contains('show')", 8), f"tahta bitti ({r['score']} puan)")
    check(wait(pg, "document.getElementById('toast').innerText.includes('Haftalık sıralamada')", 10), "haftalık sıra bildirimi")
    w = get(f"/api/weekly?id={pid}")
    check(w["me"] and w["me"]["boards"][0] == r["score"], "sunucu tahta skorunu doğruladı")
    pg.screenshot(path="/tmp/pi_shots/51_haftalik_bitti.png")
    pg.locator("#ovBtns .btn", has_text="T2").click(); pg.wait_for_timeout(400); close_cards(pg)
    check(pg.inner_text("#lvlV") == "T2", "sonraki tahtaya geçiş")
    pg.evaluate("window.__pi.showMap()")
    check(str(r["score"]) in pg.inner_text("#btnWeekly"), "harita düğmesinde haftalık toplam")

    print("2) Birincinin oyununu izle")
    pg.click("#btnBoard"); pg.wait_for_timeout(200); pg.click("[data-tab='gunluk']")
    check(wait(pg, "!!document.getElementById('watchBtn')", 8), "Günlük sekmesinde ▶ izle düğmesi")
    pg.screenshot(path="/tmp/pi_shots/52_gunluk_izle.png")
    pg.click("#watchBtn")
    check(wait(pg, "window.__pi.G && window.__pi.G.mode === 'replay'", 8), "izleme modu açıldı")
    pg.wait_for_timeout(2500)
    before = pg.evaluate("window.__pi.G.moves.length")
    pg.evaluate("(()=>{const c=document.querySelectorAll('#board .cell');c[0].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));c[0].dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));})()")
    pg.screenshot(path="/tmp/pi_shots/53_izleme.png")
    check(wait(pg, "document.getElementById('overlay').classList.contains('show') && document.getElementById('ovTitle').textContent.includes('Tekrar bitti')", 60), "tekrar sonuna kadar oynadı")
    check(pg.evaluate("window.__pi.G.s.score") == other["score"], f"izlenen skor = rakibin gerçek skoru ({other['score']})")
    check(pg.evaluate("window.__pi.G.moves.length") == len(other["moves"]), "oyuncunun dokunuşu izlemeye karışmadı")
    d = get(f"/api/daily?day={day}")
    check(not any(x["name"] == "Kemal" for x in d["top"]), "izlemek günlük skor göndermedi")
    pg.evaluate("window.__pi.showMap()")

    print("3) Arkadaş grupları")
    pg.click("#btnBoard"); pg.wait_for_timeout(200); pg.click("[data-tab='grup']")
    check(wait(pg, "!!document.getElementById('gNew')", 8), "grup sekmesi: kur / katıl")
    pg.click("#gNew"); pg.fill("#gIn", "Kemal Ailesi"); pg.click("#gGo")
    check(wait(pg, "!!document.querySelector('[data-g]')", 8), "grup kuruldu, sekme yenilendi")
    code = pg.evaluate("window.__pi.settings.group")
    check(bool(code) and code in pg.inner_text("#lbBody"), f"davet kodu görünüyor: {code}")
    pg.click("#gShare"); pg.wait_for_timeout(600)
    clip = pg.evaluate("navigator.clipboard.readText()")
    check(f"?grup={code}" in clip, "📤 Davet et: link panoya kopyalandı")
    post("/api/group/join", {"id": RIVAL, "code": code})
    pg.click("[data-tab='genel']"); pg.wait_for_timeout(300); pg.click("[data-tab='grup']")
    check(wait(pg, "document.querySelectorAll('#lbBody .lb tr').length === 2", 8), "rakip katıldı: 2 üye")
    pg.click("[data-m='bugun']"); pg.wait_for_timeout(600)
    check(pg.locator("#lbBody .lb tr").first.inner_text().startswith("🥇\tUsta Rakip"), "'Bugün' ölçütünde rakip önde")
    pg.screenshot(path="/tmp/pi_shots/54_grup.png")
    close_cards(pg)

    print("4) Davet linkiyle yeni oyuncu")
    ctx2 = b.new_context(locale="tr-TR", viewport={"width": 412, "height": 880})
    p2 = ctx2.new_page(); p2.on("pageerror", lambda e: errs.append("P2 " + str(e)))
    p2.goto(URL + "?grup=" + code)
    check(wait(p2, "document.getElementById('mcard').innerText.includes('Gruba davet edildin')", 8), "davet kartı açıldı")
    check("Kemal Ailesi" in p2.inner_text("#mcard") and "?grup" not in p2.url, "grup adı görünüyor, adres temizlendi")
    p2.screenshot(path="/tmp/pi_shots/55_davet.png")
    p2.locator("#mcard .mbtns .btn").last.click(); p2.wait_for_timeout(300)
    check(p2.is_visible("#nickIn"), "takma ad soruldu (henüz katılmamıştı)")
    p2.fill("#nickIn", "Kuzen"); p2.locator("#mcard .mbtns .btn").last.click()
    check(wait(p2, "document.querySelectorAll('#lbBody .lb tr').length === 3", 10), "katıldı, grup sıralaması açıldı: 3 üye")
    ctx2.close()

    print("5) Rozetler")
    pg.click("#btnBoard"); pg.wait_for_timeout(200); pg.click("[data-tab='rozet']")
    check(wait(pg, "document.querySelectorAll('#lbBody .bgrid > div').length === 7", 8), "7 rozet listelendi (🧮 dahil)")
    earned = [x["badge"] for x in get(f"/api/badges?id={pid}")["badges"]]
    check(pg.locator("#lbBody .bgrid > div.on").count() == len(earned), f"kazanılan rozetler renkli, diğerleri gri (oyunda kazanılan: {earned or 'yok'})")
    close_cards(pg)
    # Yeni rozet bildirimi: sunucu yanıtına rozet ekleyerek arayüz akışını sına
    def add_badge(route):
        resp = route.fetch(); body = resp.json(); body["newBadges"] = ["pi"]
        route.fulfill(response=resp, body=json.dumps(body))
    pg.route("**/api/weekly", lambda route: add_badge(route) if route.request.method == "POST" else route.continue_())
    pg.evaluate("void window.__pi.startWeekly(2)"); pg.wait_for_timeout(300); close_cards(pg)
    pg.evaluate(PLAY, 40)
    check(wait(pg, "document.getElementById('toast').innerText.includes('Yeni rozet')", 12), "🎯 yeni rozet bildirimi gösterildi")
    pg.unroute("**/api/weekly")
    pg.evaluate("window.__pi.showMap()")
    sql(f"INSERT INTO badges (player_id, badge, at) VALUES ('{pid}', 'pi', {int(time.time()*1000)}), ('{pid}', 'seri14', {int(time.time()*1000)})")
    total_badges = len(set(earned) | {"pi", "seri14"})
    pg.click("#btnBoard"); pg.wait_for_timeout(200); pg.click("[data-tab='hafta']")
    check(wait(pg, "[...document.querySelectorAll('#lbBody .lb tr')].some(t => t.innerText.includes('Kemal') && t.innerText.includes('🎯') && t.innerText.includes('🔥'))", 8), "Haftalık listede adın yanında 🎯🔥")
    pg.screenshot(path="/tmp/pi_shots/57_hafta_listesi.png")
    pg.click("[data-tab='rozet']")
    check(wait(pg, f"document.querySelectorAll('#lbBody .bgrid > div.on').length === {total_badges}", 8), f"Rozet sekmesinde {total_badges} rozet kazanılmış")
    pg.screenshot(path="/tmp/pi_shots/56_rozetler.png")
    close_cards(pg)
    b.close()

print("\nKonsol/sayfa hataları:", errs if errs else "yok")
ok = sum(res); print(f"Sonuç: {ok}/{len(res)} geçti", flush=True)
sys.exit(0 if ok == len(res) and not errs else 1)
