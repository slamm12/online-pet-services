"""Build wireframes/index.html, one page that shows every wireframe screen.

Usage: python wireframes/build.py
"""
import json, re, subprocess, sys
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = Path("/tmp/wf/project")  # gen.py writes here

OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob("*.dc.html"):
    old.unlink()
subprocess.run([sys.executable, "-X", "utf8", str(HERE / "gen.py")], check=True)

boards = json.loads((OUT / "canvas.json").read_text(encoding="utf-8"))["boards"]
number = lambda item: [int(p) if p.isdigit() else p for p in re.findall(r"\d+|\D+", item[1]["title"].split(".")[0])]
numbered = sorted((i for i in boards.items() if i[1]["title"][0].isdigit()), key=number)
phone = sorted((i for i in boards.items() if i[1]["title"][0] == "M"), key=number)
wide = [i for i in boards.items() if i not in numbered and i not in phone]
wide.sort(key=number)


def screen(fn):
    page = (OUT / fn).read_text(encoding="utf-8")
    style = re.search(r"<helmet>(.*?)</helmet>", page, re.S).group(1)
    body = re.search(r"</helmet>(.*)</x-dc>", page, re.S).group(1)
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8">' + style
            + "<style>body>div{margin:0 auto}</style></head><body>" + body.replace('.dc.html', '') + "</body></html>")


screens, titles, cards = {}, {}, {}
for fn, b in numbered + phone + wide:
    name = fn.removesuffix(".dc.html")
    screens[name], titles[name] = screen(fn), b["title"]
    k = 0.4 if b["w"] > 600 else 0.6
    cards[name] = (f'<a href="#{name}" style="width:{b["w"]*k:.0f}px"><b>{escape(b["title"])}</b>'
                   f'<span style="height:{b["h"]*k:.0f}px"><iframe data-s="{name}" title="{escape(b["title"])}" tabindex="-1" scrolling="no" '
                   f'style="width:{b["w"]}px;height:{b["h"]}px;transform:scale({k})"></iframe></span></a>')
js = lambda o: json.dumps(o, ensure_ascii=False).replace("</", "<\\/")
grid = lambda items: '<div class="g">' + "".join(cards[f.removesuffix(".dc.html")] for f, _ in items) + "</div>"

html = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Pet grooming booking wireframes</title><style>
body{margin:0;background:#f3f3f3;color:#111;font:16px/1.5 Arial,Helvetica,sans-serif}[hidden]{display:none!important}#all{padding:32px}h1{margin:0;font-size:30px}h2{margin:48px 0 12px;font-size:22px}
.g{display:flex;flex-wrap:wrap;gap:28px;align-items:flex-start}.g a{color:inherit;text-decoration:none;max-width:100%}.g b{display:block;margin-bottom:6px;font-size:14px}
.g span{display:block;overflow:hidden;background:#fff;outline:1px solid #999}.g a:hover span,.g a:focus-visible span{outline:3px solid #111}iframe{border:0;display:block}.g iframe{transform-origin:0 0;pointer-events:none}
#v{height:100vh;display:flex;flex-direction:column}#v p{margin:0;padding:10px 20px;background:#111;color:#fff;display:flex;gap:20px}#v p a{color:#fff}#v iframe{flex:1;width:100%;background:#fff}
</style></head><body><div id="v" hidden><p><a href="#">All screens</a><span id="t"></span></p></div><main id="all"><h1>Pet grooming booking wireframes</h1><p>Click any screen to open it full size. Buttons on the screens lead to the next one.</p>
<h2>All screens by number</h2>""" + grid(numbered) + "<h2>Owner, staff and administrator on a phone</h2>" + grid(phone) + "<h2>Customer booking on a computer</h2>" + grid(wide) + """</main>
<script>const S=""" + js(screens) + ";\nconst T=" + js(titles) + """;
document.querySelectorAll('iframe[data-s]').forEach(f=>f.srcdoc=S[f.dataset.s]);
const v=document.getElementById('v'),all=document.getElementById('all'),J="<script>addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;const h=a.getAttribute('href');e.preventDefault();if(h[0]!=='#')parent.postMessage({go:h},'*');else if(h[1])document.getElementById(h.slice(1))?.scrollIntoView()})<\\/script>";
let y=0;
function show(){const n=location.hash.slice(1),on=Object.hasOwn(S,n);if(on&&v.hidden)y=scrollY;v.hidden=!on;all.hidden=on;v.querySelector('iframe')?.remove();
if(on){document.getElementById('t').textContent=T[n];const f=document.createElement('iframe');f.title=T[n];f.srcdoc=S[n].replace('</body>',()=>J+'</body>');v.append(f)}else scrollTo(0,y)}
addEventListener('message',e=>{if(e.data&&Object.hasOwn(S,e.data.go))location.hash=e.data.go});addEventListener('hashchange',show);show();</script></body></html>
"""
(HERE / "index.html").write_text(html, encoding="utf-8")
print(f"Wrote {len(screens)} screens to {HERE / 'index.html'}")
