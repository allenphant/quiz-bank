# Packs the app + shim + backend + seed into one page (one.html), so a page load is one request.
import re,base64,pathlib,json
R=pathlib.Path(__file__).resolve().parents[2]; H=pathlib.Path(__file__).resolve().parent
s=(R/'index.html').read_text()
safe=lambda t:t.replace('</script','<\\/script')
def js(m):
    n=m.group(1); t=safe((R/n).read_text())
    x=f'<script data-src="{n}">\n{t}\n</script>'
    return x+('\n<script>window.__DRY_CONFIG__();</script>' if n=='js/config.js' else '')
s=re.sub(r'<script src="\./(js/[\w.]+)\?v=[\d.]+"></script>',js,s)
s=re.sub(r'<link rel="stylesheet" href="\./css/style\.css[^>]*>',lambda m:'<style>'+(R/'css/style.css').read_text()+'</style>',s)
s=s.replace('<link rel="manifest" href="./manifest.webmanifest">','')
s=s.replace('<head>','<head>\n  <base href="../../">',1)
shim=safe((H/'shim.js').read_text()+(H/'big.js').read_text()+(H/'rounds.js').read_text()); be=base64.b64encode((H/'backend.js').read_bytes()).decode()
i=s.index('  <script src="https://cdn.jsdelivr.net/npm/katex')
s=s[:i]+f'<script type="application/json" id="drySeed">{(H/"seed.enc.json").read_text()}</script>\n<script>window.__DRY_BE__="{be}";</script>\n<script>{shim}</script>\n'+s[i:]
(H/'one.html').write_text(s); print(len(s))
