#!/usr/bin/env python3
"""Builds a self-contained HTML + PDF from a Markdown report in docs/ (images inlined,
resized to 1280 px JPEG). Usage: python3 tools/report-pdf.py docs/12-RAPPORT-GLOBAL.md docs/12-RAPPORT-GLOBAL.pdf
Needs: pip install markdown pillow ; Playwright (preinstalled in the cloud)."""
import base64, io, os, re, subprocess, sys, tempfile
import markdown
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
base = os.path.dirname(os.path.abspath(src))
md = open(src, encoding='utf-8').read()

def inline(m):
    alt, path = m.group(1), m.group(2)
    p = os.path.join(base, path)
    if not os.path.exists(p):
        raise SystemExit(f'image manquante : {path}')
    im = Image.open(p).convert('RGB'); im.thumbnail((1280, 1280))
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=76)
    data = base64.b64encode(buf.getvalue()).decode()
    return f'<figure><img src="data:image/jpeg;base64,{data}" alt="{alt}"><figcaption>{alt}</figcaption></figure>'

# python-markdown needs a blank line before a list (GitHub does not): add it
lines, fixed = md.split('\n'), []
item = re.compile(r'^\s*([-*]|\d+\.)\s')
for i, l in enumerate(lines):
    if item.match(l) and fixed and fixed[-1].strip() and not item.match(fixed[-1]) and not fixed[-1].startswith(('  ', '|', '```')):
        fixed.append('')
    fixed.append(l)
md = '\n'.join(fixed)
md = re.sub(r'!\[([^\]]*)\]\(([^)]+)\)', inline, md)
body = markdown.markdown(md, extensions=['tables', 'fenced_code'])
css = """
@page { size: A4; margin: 14mm 13mm; }
body { font-family: Georgia, 'DejaVu Serif', serif; color: #1d1830; font-size: 10.5pt; line-height: 1.45; }
h1 { font-size: 22pt; color: #3F2F7B; border-bottom: 3px solid #F0A56F; padding-bottom: 6px; }
h2 { font-size: 15pt; color: #3F2F7B; margin-top: 22px; break-after: avoid; }
h3 { font-size: 12pt; color: #0B8FA3; break-after: avoid; }
table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 9.5pt; break-inside: avoid; }
th, td { border: 1px solid #cfc6e0; padding: 4px 6px; vertical-align: top; text-align: left; }
th { background: #ece6f6; }
code { background: #f2eef8; padding: 0 3px; font-size: 9pt; }
pre { background: #f2eef8; padding: 8px; font-size: 8pt; break-inside: avoid; white-space: pre-wrap; }
figure { margin: 10px 0 14px; break-inside: avoid; text-align: center; }
figure img { max-width: 100%; max-height: 118mm; border-radius: 4px; }
figcaption { font-size: 9pt; color: #5a5070; font-style: italic; margin-top: 3px; }
hr { border: 0; border-top: 1px solid #ddd; }
"""
html = f'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>THE ABSENCE OF EVERYTHING — Rapport global</title><style>{css}</style></head><body>{body}</body></html>'
tmp = os.path.join(tempfile.mkdtemp(), 'report.html')
open(tmp, 'w', encoding='utf-8').write(html)
js = f"""const {{ chromium }} = require('playwright');
(async () => {{ const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://{tmp}'); await p.pdf({{ path: {out!r}, format: 'A4', printBackground: true, margin: {{ top: '14mm', bottom: '14mm', left: '13mm', right: '13mm' }} }});
await b.close(); }})();"""
subprocess.run(['node', '-e', js], check=True)
print('PDF :', out, f'{os.path.getsize(out) / 1e6:.1f} Mo')
