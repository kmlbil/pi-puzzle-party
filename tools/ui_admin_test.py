# Yönetim sayfası + istemcide ad filtresi testi (yerel worker :8787, sayfa :8765; .dev.vars anahtarı)
import json, sys, urllib.request
from playwright.sync_api import sync_playwright
API, KEY = "http://127.0.0.1:8787", "yerel-test-anahtari-0123456789abcdef"
res, errs = [], []
def check(c, n): res.append(bool(c)); print(("  ✓ " if c else "  ✗ ") + n, flush=True)
def post(path, body, ip):
    req = urllib.request.Request(API + path, data=json.dumps(body).encode(), method="POST",
        headers={"Content-Type": "application/json", "CF-Connecting-IP": ip})
    try: return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())
def lb(): return json.loads(urllib.request.urlopen(API + "/api/leaderboard").read())["top"]

# Örnek oyuncular: gerçek galibiyet kaydı için oyundaki motorla bir oyun oynatmak yerine ad + gizlilik yeterli; seviye 1 kazanımı node ile
import subprocess
sub = subprocess.run(["node", "-e", """
const E=require('./src/engine.js'),LG=require('./src/levelgen.js'),S=require('./tools/sim.js'),L=require('./tools/levels.json');
const spec=LG.specFor(1,L[0]);for(let sd=1;;sd++){const s=E.createState(spec,{rand:E.mulberry32(sd),upgrades:new Array(10).fill(1)}),r=E.mulberry32(sd^9),mv=[];
while(s.moves>0&&!E.isWon(s)){const m=S.chooseMove(s,'greedy',r);E.applyMove(s,m,false);mv.push(m);} if(E.isWon(s)){console.log(JSON.stringify({seed:sd,moves:mv}));break;}}"""],
    capture_output=True, text=True, check=True)
win = json.loads(sub.stdout)
ids = {"Ayse": "aaaaaaaa-0000-4000-8000-000000000001", "Mert": "aaaaaaaa-0000-4000-8000-000000000002", "Kotu Niyet": "aaaaaaaa-0000-4000-8000-000000000003"}
for i, (n, pid) in enumerate(ids.items()):
    post("/api/player", {"id": pid, "name": n}, f"10.1.1.{i+1}")
    post("/api/result", {"id": pid, "level": 1, "seed": win["seed"], "moves": win["moves"], "upg": [1]*10}, f"10.1.1.{i+1}")
check(sum(1 for x in lb() if x["name"] in ids) == 3, "3 örnek oyuncu sıralamada")
subprocess.run(["/home/claude/wrtool/node_modules/.bin/wrangler", "d1", "execute", "pi-puzzle-db", "--local", "--command",
    "INSERT OR REPLACE INTO level_stats (level, attempts, wins) VALUES (5, 200, 40), (6, 120, 100), (7, 12, 6)"],
    capture_output=True, check=True, env={"CI": "1", "WRANGLER_SEND_METRICS": "false", "PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/root"})

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(locale="tr-TR", viewport={"width": 900, "height": 900})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "401" not in m.text and "Failed to load" not in m.text else None)

    print("1) Oyunda kaba takma ad")
    pg.goto("http://localhost:8765/"); pg.wait_for_timeout(400)
    pg.evaluate("void window.__pi.askJoin()"); pg.wait_for_timeout(250)
    pg.fill("#nickIn", "S1kt1r"); pg.locator("#mcard .mbtns .btn").last.click(); pg.wait_for_timeout(800)
    check("kullanılamaz" in pg.inner_text("#nickErr"), "sunucu reddetti, oyuncuya açık mesaj: " + pg.inner_text("#nickErr"))
    check(pg.evaluate("window.__pi.settings.online") is not True, "katılım gerçekleşmedi")

    print("2) Yönetim sayfası")
    pg.goto("http://localhost:8765/admin.html?api=" + API); pg.wait_for_timeout(400)
    pg.fill("#key", "yanlis-anahtar-yanlis-anahtar-123"); pg.click("#go"); pg.wait_for_timeout(600)
    check("yanlış" in pg.inner_text("#loginErr") and pg.is_hidden("#panel"), "yanlış anahtar reddedildi")
    pg.fill("#key", KEY); pg.click("#go"); pg.wait_for_selector("#panel:not([hidden])", timeout=5000); pg.wait_for_timeout(500)
    check(pg.locator("#rows tr").count() == 3, "giriş yapıldı, 3 oyuncu listelendi")
    check(pg.inner_text("#kTries") != "–" and pg.locator("#durak svg rect").count() == 16, "durak bazında geçme grafiği (16 durak)")
    check(pg.locator("#dau svg rect").count() == 28 and pg.inner_text("#kActive") != "–", "14 günlük aktif oyuncu grafiği + 7 günlük aktif")
    check("çok zor" in pg.inner_text("#cmp"), "gerçek ↔ hedef: zor bulunan seviye işaretlendi")
    pg.screenshot(path="/tmp/pi_shots/41_yonetim_panel.png", full_page=True)
    pg.fill("#q", "Kotu"); pg.click("#search"); pg.wait_for_timeout(500)
    check(pg.locator("#rows tr").count() == 1, "arama çalışıyor")
    pg.click("#rows button.bad"); pg.wait_for_timeout(700)
    check("gizlendi" in pg.inner_text("#rows"), "Gizle → durum 'gizlendi'")
    check(not any(x["name"] == "Kotu Niyet" for x in lb()), "sunucu sıralamasında artık yok")
    pg.fill("#q", ""); pg.click("#search"); pg.wait_for_timeout(500)
    pg.screenshot(path="/tmp/pi_shots/40_yonetim.png", full_page=True)
    pg.reload(); pg.wait_for_selector("#panel:not([hidden])", timeout=5000)
    check(True, "sayfa yenilenince oturum sürüyor (sekme kapanınca biter)")
    pg.fill("#q", "Kotu"); pg.click("#search"); pg.wait_for_timeout(500)
    pg.click("#rows button.good"); pg.wait_for_timeout(700)
    check(any(x["name"] == "Kotu Niyet" for x in lb()), "Geri al → sıralamaya döndü")
    pg.fill("#q", "Mert"); pg.click("#search"); pg.wait_for_timeout(500)
    pg.click("#rows button[data-del]"); pg.wait_for_timeout(200)
    check("Emin misin" in pg.inner_text("#rows") and pg.locator("#rows tr").count() == 1, "Sil: ilk dokunuş yalnızca onay ister")
    pg.click("#rows button[data-del]"); pg.wait_for_timeout(800)
    check(pg.locator("#rows button[data-del]").count() == 0 and "silindi" in pg.inner_text("#listErr"), "Sil: ikinci dokunuşta oyuncu ve verisi silindi")
    check(not any(x["name"] == "Mert" for x in lb()), "silinen oyuncu sıralamada yok")
    pg.click("#out"); check(pg.is_visible("#login"), "çıkış")
    b.close()
print("Hatalar:", errs or "yok"); ok = sum(res); print(f"Sonuç: {ok}/{len(res)} geçti")
sys.exit(0 if ok == len(res) and not errs else 1)
