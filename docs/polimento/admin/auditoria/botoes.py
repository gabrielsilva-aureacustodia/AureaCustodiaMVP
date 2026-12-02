"""Adaptação da auditoria-botoes-campos.py (aprendizado_frontend/ferramentas) ao painel do Real Olímpico.
Classes daqui: .btn-gold (primário), .btn-outline (secundário), .btn-danger/perigo; <input>/<textarea>/<select> crus;
confirm() do navegador; botão sem type. Uso: python -I botoes.py <raiz-do-repo>"""
import re, sys
from pathlib import Path
R = Path(sys.argv[1])
arqs = sorted((R/"src/app/(admin)").glob("**/*.tsx")) + sorted((R/"src/components/admin").glob("**/*.tsx")) + sorted((R/"src/app/painel").glob("**/*.tsx"))
SENS = re.compile(r"cpf|cnpj|documento|telefone|celular|whatsapp|cep|email|valor|percent|senha|codigo|banco|agencia|conta|pix|nome", re.I)
T = dict(prim=0, sec=0, perigo=0, mais1prim=0, sem_auto=0, confirm=0, sem_type=0, inputs=0, use_client=0, estilo_inline=0, aria_label=0)
for p in arqs:
    s = p.read_text(encoding="utf-8"); rel = p.relative_to(R).as_posix()
    prim = len(re.findall(r"btn-gold|variante=\"gold\"", s)); sec = len(re.findall(r"btn-outline", s))
    perigo = len(re.findall(r"btn-danger|adm-perigo|btn-perigo", s))
    inputs = re.findall(r"<(?:input|textarea)\b([^>]*?)/?>", s, re.S)
    sem = []
    for c in inputs:
        if 'type="hidden"' in c or 'type="checkbox"' in c or 'type="radio"' in c or 'type="file"' in c: continue
        n = re.search(r"(?:name|id|placeholder|aria-label)=[\"{']([^\"}']+)", c)
        alvo = (n.group(1) if n else c)
        if SENS.search(alvo) and "autoComplete" not in c and "inputMode" not in c: sem.append(alvo[:30])
    conf = len(re.findall(r"\bconfirm\(", s)); semtype = len(re.findall(r"<button(?![^>]*\btype=)", s, re.S))
    uc = 1 if re.match(r"\s*['\"]use client['\"]", s) else 0
    est = len(re.findall(r"style=\{\{", s)); al = len(re.findall(r"aria-label=", s))
    T['prim']+=prim; T['sec']+=sec; T['perigo']+=perigo; T['mais1prim']+= 1 if prim>1 else 0; T['sem_auto']+=len(sem)
    T['confirm']+=conf; T['sem_type']+=semtype; T['inputs']+=len(inputs); T['use_client']+=uc; T['estilo_inline']+=est; T['aria_label']+=al
    if prim>1 or sem or conf or semtype or est>3:
        print(f"{rel:70} prim={prim} sec={sec} perigo={perigo} confirm()={conf} button_sem_type={semtype} style_inline={est} sem_autocomplete={sem}")
print("\nTOTAL", len(arqs), "arquivos:", T)
