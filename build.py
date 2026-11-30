# Gera o site a partir de template.html, cursos.json e dados.csv
import json,csv,os,re
courses=json.load(open("cursos.json",encoding="utf-8"))
def num(s): return float(s.replace(",",".")) if s else None
rows=[]
for n,r in enumerate(csv.DictReader(open("dados.csv",encoding="utf-8-sig"),delimiter=";"),2):
    try:
        assert r["curso"] in courses and r["vaga"] in ("nr","rp","ni","pcd")
        c=r["corte"].strip()
        c="-" if c=="-" else num(c)
        q=[int(r[k]) if r[k].strip() else None for k in ("vagas","chamados")]
        rows.append([int(r["ano"]),r["curso"],r["vaga"],c,*q,r["rodou_ate"].strip() or None])
    except Exception:
        raise SystemExit(f"Erro na linha {n} do dados.csv: {dict(r)}")
data=json.dumps({"courses":courses,"rows":rows},ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
template=open("template.html",encoding="utf-8").read()
def gerar(admin):
    fora,dentro=("publico","admin") if admin else ("admin","publico")
    p=re.sub(rf"(<!--{fora}-->|/\*{fora}\*/).*?(<!--/{fora}-->|/\*/{fora}\*/)","",template,flags=re.S)
    p=re.sub(rf"<!--/?{dentro}-->|/\*/?{dentro}\*/","",p)
    return p.replace("/*DATA*/null",data)
def salvar(caminho,page):
    open(caminho,"w",encoding="utf-8").write('<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>\n'+page+'\n</body></html>\n')
os.makedirs("public",exist_ok=True)
salvar("public/index.html",gerar(False))  # vai para o site
salvar("admin.html",gerar(True))          # só no seu computador
open("corte-uerj.html","w",encoding="utf-8").write(gerar(False))
print(len(courses),"cursos,",len(rows),"linhas de dados")
