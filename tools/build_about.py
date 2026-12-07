"""Turn README.md into the dashboard's "About the model" tab.

Usage (from the repo root):  python tools/build_about.py
Writes data/about.js. Needs the `markdown` package:  pip install markdown
LaTeX in the README ($...$ and $$...$$) is converted to simple HTML so the
page needs no math library.
"""
import json, os, re
import markdown

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
text = open(os.path.join(root, 'README.md'), encoding='utf-8').read()

def latex_to_html(s):
    s = s.strip()
    rep = [(r'\\tfrac\{1\}\{2\}', '½'), (r'\\sum', 'Σ'), (r'\\max', 'max'), (r'\\min', 'min'),
           (r'\\Delta', 'Δ'), (r'\\in', '∈'), (r'\\\{', '{'), (r'\\\}', '}'),
           (r'\\;', '&nbsp;'), (r'\\,', '&thinsp;')]
    for a, b in rep:
        s = re.sub(a, b, s)
    # subscripts like _{dstk} or _{d,s,t,k} or _s
    s = re.sub(r'_\{([^}]*)\}', r'<sub>\1</sub>', s)
    s = re.sub(r'_([A-Za-z0-9])', r'<sub>\1</sub>', s)
    # wrap single-letter variables in <i>
    s = re.sub(r'(?<![A-Za-z</&;])([a-zA-Z])(?![A-Za-z>;])', r'<i>\1</i>', s)
    return s

store = []
def keep(html):
    store.append(html)
    return f'@@MATH{len(store)-1}@@'

text = re.sub(r'\$\$(.+?)\$\$', lambda m: keep(f'<div class="eq">{latex_to_html(m.group(1))}</div>'), text, flags=re.S)
# inline math: like GitHub, the opening $ can't be followed by a space and the closing $ can't follow one;
# an opening $ followed by a digit is a price ($80), not math
text = re.sub(r'(?<![\w$])\$(?![\d\s$])([^$\n]+?)(?<!\s)\$(?![\w$])',
              lambda m: keep(f'<span class="ieq">{latex_to_html(m.group(1))}</span>'), text)

html = markdown.markdown(text, extensions=['tables', 'fenced_code', 'toc'])
html = re.sub(r'(<p>)?@@MATH(\d+)@@(</p>)?', lambda m: store[int(m.group(2))] if m.group(1) and m.group(3)
              else (m.group(1) or '') + store[int(m.group(2))] + (m.group(3) or ''), html)

os.makedirs(os.path.join(root, 'data'), exist_ok=True)
with open(os.path.join(root, 'data', 'about.js'), 'w', encoding='utf-8') as f:
    f.write('window.ABOUT_HTML=' + json.dumps(html) + ';')
print('wrote data/about.js', len(html), 'chars')
