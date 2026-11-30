# Corte UERJ

Simulador e histórico de notas de corte. Projeto independente, sem vínculo com a UERJ.

## Arquivos
- `dados.csv`: cortes, vagas, chamados e reclassificações
- `cursos.json`: cursos e provas específicas
- `template.html`: interface
- `build.py`: gera `public/index.html` (site) e `admin.html` (edição, uso local)
- `vercel.json`: configuração do deploy

## Rodar
    python build.py
    python -m http.server 8000 --directory public

Abra http://localhost:8000. No macOS ou Linux, use `python3`.

## Editar dados
Abra `admin.html` no navegador, cadastre na aba Dados, exporte e cole no `dados.csv`.

## Publicar uma mudança
    python build.py
    git add .
    git commit -m "Atualiza dados"
    git push

A Vercel publica a pasta `public` e não roda o build. Rode `build.py` antes do commit.
