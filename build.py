# Gera o site a partir de template.html, cursos.json e dados.csv
import json,csv,os
courses=json.load(open("cursos.json",encoding="utf-8"))
def num(s): return float(s.replace(",",".")) if s else None
rows=[]
for n,r in enumerate(csv.DictReader(open("dados.csv",encoding="utf-8-sig"),delimiter=";"),2):
    try:
        assert r["curso"] in courses and r["vaga"] in ("nr","rp","ni","pcd","res","tot")
        c=r["corte"].strip()
        c="-" if c=="-" else num(c)
        q=[int(r[k]) if r[k].strip() else None for k in ("vagas","chamados")]
        rows.append([int(r["ano"]),r["curso"],r["vaga"],c,*q,r["rodou_ate"].strip() or None])
    except Exception:
        raise SystemExit(f"Erro na linha {n} do dados.csv: {dict(r)}")
MATERIAS=json.load(open("materias.json",encoding="utf-8"))
quest=[]
if os.path.exists("questoes.csv"):
    for n,r in enumerate(csv.DictReader(open("questoes.csv",encoding="utf-8-sig",newline=""),delimiter=";"),2):
        try:
            d=r["dificuldade"].strip();m=r["materia"].strip()
            assert m in MATERIAS, "matéria fora da lista de materias.json"
            assert r["tema"].strip() and all(x.strip() and len(x.strip())<=80 for x in r["tema"].split("|")) and d in ("facil","medio","dificil","")
            assert (d=="")==(m=="Redação"), "só a Redação fica sem dificuldade"
            quest.append([int(r["ano"]),m,int(r["numero"]),r["tema"].strip(),d,(r.get("enunciado") or "").strip(),(r.get("gabarito") or "").strip(),[x for x in (r.get("enunciado_img") or "").split("|") if x],[x for x in (r.get("gabarito_img") or "").split("|") if x]])
        except Exception as e:
            raise SystemExit(f"Erro na linha {n} do questoes.csv: {dict(r)} {e}")
provas=[]
if os.path.exists("provas.csv"):
    for n,r in enumerate(csv.DictReader(open("provas.csv",encoding="utf-8-sig",newline=""),delimiter=";"),2):
        u=r["url"].strip();g=(r.get("gabarito") or "").strip()
        if not (r["materia"].strip() in MATERIAS and (u or g) and all(x=="" or x.startswith(("http://","https://")) for x in (u,g))):
            raise SystemExit(f"Erro na linha {n} do provas.csv: {dict(r)}")
        provas.append([int(r["ano"]),r["materia"].strip(),u,g])
novos=[]
if os.path.exists("novos.csv"):
    for n,r in enumerate(csv.DictReader(open("novos.csv",encoding="utf-8-sig",newline=""),delimiter=";"),2):
        if r["curso"].strip() not in courses: raise SystemExit(f"Erro na linha {n} do novos.csv: curso desconhecido {r['curso']}")
        novos.append(r["curso"].strip())
data=json.dumps({"courses":courses,"rows":rows,"questoes":quest,"materias":MATERIAS,"provas":provas,"novos":novos},ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
WRAP='<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>\n%s\n</body></html>\n'
os.makedirs("public",exist_ok=True)
site=open("template.html",encoding="utf-8").read().replace("/*DATA*/null",data)
open("public/index.html","w",encoding="utf-8").write(WRAP%site)
nomes=json.dumps(list(courses),ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
mats=json.dumps(MATERIAS,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
adm=open("admin.template.html",encoding="utf-8").read().replace("/*DATA*/null",nomes).replace("/*MAT*/null",mats)
open("public/admin.html","w",encoding="utf-8").write(WRAP%adm)
print(len(courses),"cursos,",len(rows),"linhas de dados,",len(quest),"questões -> public/index.html e public/admin.html")
