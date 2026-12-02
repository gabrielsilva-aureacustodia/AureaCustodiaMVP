"""Adaptação da auditoria-tabelas-largas.py ao painel: <table> crua com <th>; conta colunas do thead, ações por <td>,
1ª coluna fixa (adm-tabela-fixa / position:sticky), legenda (<caption>/aria-label) e envoltório rolável (table-wrap).
Uso: python -I tabelas.py <raiz-do-repo>"""
import re, sys
from pathlib import Path
R = Path(sys.argv[1])
arqs = sorted((R/"src/app/(admin)").glob("**/*.tsx")) + sorted((R/"src/components/admin").glob("**/*.tsx"))
# Desde 25/10/2026 a 1ª coluna fixa é uma regra só em admin.css para toda .table-scroll > .audit-table.
css = (R/"src/styles/admin.css").read_text(encoding="utf-8")
fixa_global = ".table-scroll .audit-table td:first-child" in css and "position:sticky" in css
tot = dict(tabelas=0, largas7=0, com_fixa=0, com_legenda=0, celulas_3acoes=0, sem_scope=0)
for p in arqs:
    s = p.read_text(encoding="utf-8")
    for m in re.finditer(r"<table\b([^>]*)>", s):
        fim = s.find("</table>", m.start()); bloco = s[m.start(): fim if fim>0 else m.start()+6000]
        thead = re.search(r"<thead>(.*?)</thead>", bloco, re.S)
        cols = len(re.findall(r"<th\b", thead.group(1))) if thead else 0
        tds = re.findall(r"<td\b.*?</td>", bloco, re.S)
        acoes = max((len(re.findall(r"<button|<BotaoAcao|<Link |<a |<form", t)) for t in tds), default=0)
        antes = s[max(0, m.start()-300): m.start()]
        fixa = fixa_global and 'audit-table' in m.group(1) and 'table-scroll' in antes or "adm-tabela-fixa" in m.group(1) or "adm-tabela-fixa" in antes
        leg = "<caption" in bloco or "aria-label" in m.group(1) or "aria-labelledby" in m.group(1)
        scope = 'scope=' in bloco
        tot['tabelas']+=1; tot['largas7']+= cols>=7; tot['com_fixa']+=fixa; tot['com_legenda']+=leg; tot['celulas_3acoes']+= acoes>=3; tot['sem_scope']+= not scope
        if cols>=7 or acoes>=3 or not fixa:
            print(f"{p.relative_to(R).as_posix():62} colunas={cols:2} ações_máx={acoes} fixa={'s' if fixa else 'n'} legenda={'s' if leg else 'n'} scope={'s' if scope else 'n'}")
print("\nTOTAL:", tot)
