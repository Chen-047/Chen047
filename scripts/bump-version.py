#!/usr/bin/env python3
"""更新網站版本號（快取破壞）。

用法：python3 scripts/bump-version.py            # 自動：今天日期-流水號
      python3 scripts/bump-version.py 2027.01.01-1  # 指定版本號

會一次改掉 index.html 裡所有 ?v=…、<meta name="app-version">，
並檢查 js/ 底下（vendor 除外）每個模組都已列在 importmap 中。
"""
import datetime, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
INDEX = ROOT / 'index.html'
html = INDEX.read_text(encoding='utf-8')

old = re.search(r'<meta name="app-version" content="([^"]+)">', html).group(1)
if len(sys.argv) > 1:
    new = sys.argv[1]
else:
    today = datetime.date.today().strftime('%Y.%m.%d')
    n = int(old.split('-')[1]) + 1 if old.startswith(today + '-') else 1
    new = f'{today}-{n}'

html = html.replace(f'content="{old}"', f'content="{new}"')
html = re.sub(r'\?v=[^"\'\s]+', f'?v={new}', html)
INDEX.write_text(html, encoding='utf-8')
print(f'版本號：{old} → {new}')

missing = [p.relative_to(ROOT).as_posix() for p in sorted((ROOT / 'js').rglob('*.js'))
           if 'vendor' not in p.parts and f'"./{p.relative_to(ROOT).as_posix()}"' not in html]
if missing:
    print('⚠️  以下檔案沒有列在 index.html 的 importmap，請補上：', *missing, sep='\n  ')
    sys.exit(1)
