"""Re-import terms from Excel with 5 professional categories."""
import os, sys, requests, xlrd

# Find the Excel file in the materials directory
BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DOC_DIR = os.path.join(BASE, "毕设材料")
print(f"Looking in: {DOC_DIR}")
xls_path = None
try:
    for root, dirs, files in os.walk(DOC_DIR):
        for f in files:
            if '词汇' in f and f.endswith('.xls'):
                xls_path = os.path.join(root, f)
                break
        if xls_path:
            break
except Exception as e:
    print(f"Walk error: {e}")
    # Fallback: try known path
    known = os.path.join(BASE, "毕设材料", "石油术语词汇类", "石油专业词汇.xls")
    if os.path.exists(known):
        xls_path = known

if not xls_path:
    print("Excel file not found!")
    sys.exit(1)

print(f"Found: {xls_path}")

# Get auth token
r = requests.post('http://localhost:8080/api/v1/auth/quick-login',
    json={'role': 'admin'}, headers={'Content-Type': 'application/json'})
TOKEN = r.json()['data']['token']
H = {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + TOKEN}

wb = xlrd.open_workbook(xls_path)

RULES = {
    '岩性术语': ['岩', '砂', '泥', '灰岩', '白云岩', '砾岩', '角砾岩', '火山岩', '花岗岩', '玄武岩',
                 '页岩', '粘土', '碳酸盐', '石灰', '大理', '石英', '膨润土', '石膏', '煤层', '盐岩',
                 '片岩', '千枚岩', '板岩', '燧石', '铝土'],
    '颜色描述': ['色', '灰', '棕', '褐', '绿', '红', '黄', '白', '黑', '暗', '浅', '深', '杂色', '花斑'],
    '油气显示': ['油', '气', '烃', '荧光', '沥青', '气测', '全烃', '甲烷', '乙烷', '凝析油',
                 '天然气', '原油', '显示', '油迹', '油斑', '油浸', '含油', '地化'],
    '录井项目': ['录井', '钻时', '岩屑', '取心', '井壁', '定量荧光', '地化录井', '核磁',
                 'X射线', '元素录井', '工程录井', '综合录井', '钻井液录井'],
    '参数名称': ['井深', '钻压', '转速', '排量', '密度', '粘度', '失水', '切力', '含砂', 'pH',
                 '氯离子', '钙离子', '温度', '压力', '扭矩', '泵压', '排量', '池体积', '电导',
                 '摩阻', '迟到时间', 'WOB', 'ROP', 'RPM', 'SPP'],
}


def classify(cn, en):
    text = cn + ' ' + en
    best, best_score = '录井项目', 0
    for cat, keywords in RULES.items():
        score = sum(1 for kw in keywords if kw in text)
        if score > best_score:
            best, best_score = cat, score
    return best


terms = []
for si in range(1, wb.nsheets):
    sheet = wb.sheet_by_index(si)
    for r in range(1, sheet.nrows):
        nc = sheet.ncols
        for col_offset in [0, 4]:
            if nc <= col_offset + 2:
                continue
            cn = str(sheet.cell_value(r, col_offset + 2)).strip()
            en = str(sheet.cell_value(r, col_offset + 1)).strip()
            desc = str(sheet.cell_value(r, col_offset + 3)).strip() if nc > col_offset + 3 else ''
            if cn and en and len(cn) > 1 and not cn.isdigit() and len(cn) < 50:
                if desc in (en, cn, 'None', ''):
                    desc = ''
                terms.append({'cn': cn, 'en': en, 'desc': desc, 'cat': classify(cn, en)})

from collections import Counter
counts = Counter(t['cat'] for t in terms)
print("Category distribution:")
for c, n in counts.most_common():
    print(f"  {c}: {n}")

imported = 0
for t in terms:
    body = {'termCn': t['cn'], 'termEn': t['en'], 'abbreviation': '',
            'category': t['cat'], 'definition': t['desc']}
    r = requests.post('http://localhost:8080/api/v1/terms', json=body, headers=H)
    if r.status_code == 200:
        data = r.json()
        if data.get('code') == 200:
            imported += 1

print(f"\nImported {imported}/{len(terms)} terms")
