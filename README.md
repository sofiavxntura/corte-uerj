# Corte UERJ

Site independente (não oficial) com simulador de nota e histórico de cortes do vestibular da UERJ.

## Estrutura

- `dados.csv`: dados do histórico (`ano;curso;vaga;corte;vagas;chamados;rodou_ate`). Vagas: `nr`, `rp`, `ni`, `pcd` (por cota) `res` (vagas ocupadas pela reserva, qualquer cota) e `tot` (curso todo: vagas totais, chamados no total e até onde a lista rodou). `res` e `tot` não têm corte. Corte `-` = NC (não consta); vazio = sem dado.
- `questoes.csv`: questões das provas para a aba Raio-X (`ano;materia;numero;tema;dificuldade;enunciado;gabarito;enunciado_img;gabarito_img`; as fotos são nomes de arquivos gerados pelo admin, separados por `|`). A matéria deve ser uma das de `materias.json`. Vários temas na mesma questão: separe com `|` (ex.: `Geometria|Teorema de Tales`; até 5). Dificuldade: `facil`, `medio` ou `dificil`; a Redação fica sem dificuldade (o enunciado dela é a proposta). Textos com `;`, aspas ou quebra de linha ficam entre aspas. Mais fácil editar pelo `/admin`. Depois de editar o arquivo, rode `python build.py`.
- `provas.csv`: link da prova na íntegra por ano e matéria (`ano;materia;url;gabarito`). Também editável pelo `/admin`.
- `novos.csv`: cursos com a etiqueta "novo curso" (uma coluna, `curso`). Também editável pelo `/admin`.
- `materias.json`: lista fixa de matérias do Raio-X.
- `cursos.json`: cursos e disciplinas específicas (peso 2 e peso 1).
- `template.html` / `admin.template.html`: modelos das páginas.
- `build.py`: gera `public/index.html` e `public/admin.html`.
- `api/dados.js`: função da Vercel que lê e grava o CSV no Vercel Blob.

## Rodar localmente

```
python build.py
```
Abra `public/index.html` no navegador. (O admin só salva quando está publicado na Vercel.)

## Deploy (GitHub + Vercel)

1. `python build.py`
2. `git add . && git commit -m "atualiza" && git push`
3. Na Vercel: Add New > Project > importe o repositório. Não precisa de build command.

## Admin online (editar o dados.csv pelo site)

Fica em `https://SEU-SITE.vercel.app/admin`. **Sem senha**: qualquer pessoa com o link consegue editar. Use só enquanto estiver testando.

### Configuração (uma vez)

1. No painel da Vercel, abra o projeto > **Storage** > **Create** > **Blob**.
2. Escolha acesso **Private** (não dá para mudar depois).
3. Conecte o Blob ao projeto, em todos os ambientes (Production, Preview, Development).
4. Faça um novo deploy (Deployments > Redeploy).

Os nomes dos botões podem variar um pouco no painel.

### Como usar

- Escolha o ano e o curso, edite os cortes e clique em **Salvar**. O site público atualiza na hora (e quando a aba volta ao foco).
- Ano novo: basta digitar o ano.
- A caixa "CSV completo" (e o botão Copiar) serve para copiar tudo de volta para o `dados.csv` do projeto e manter o GitHub em dia.
- Os dados salvos no Blob têm prioridade sobre o `dados.csv` do projeto.
- Cada salvamento cria backup em `backup/dados-<data>.csv` no Blob (últimos 50).

### Travar ou remover o admin

- Rápido: na Vercel, em Settings > Environment Variables, crie `BLOQUEAR_EDICAO=1` e faça redeploy. O salvamento passa a responder 403.
- Definitivo: apague `admin.template.html`, a linha do `admin.html` em `build.py` e `api/dados.js` (ou só o trecho do POST), rode `python build.py` e faça push.

### Fotos nas questões

As fotos ficam no GitHub, na pasta `public/img/` (não usam o Blob).

1. Coloque a foto em `public/img/`, com nome sem espaços (ex.: `2025-fisica-q3.jpg`; só letras, números, ponto, hífen e sublinhado).
2. Opcional, para o repositório não crescer: `pip install pillow` (uma vez) e `python reduzir_fotos.py`. Ele limita cada foto a 1600 px e recompacta.
3. Faça commit e push. Quando o deploy terminar, a foto passa a existir no site.
4. No `/admin`, na questão, escreva o nome do arquivo em "Fotos do enunciado" ou "Fotos do gabarito" (até 6, separados por vírgula) e clique em **Salvar questões**. A miniatura só aparece depois que a foto foi publicada.

### Regra da ampla

Nas cotas (rede pública, negros/indígenas/quilombolas, PcD), se o corte da ampla concorrência (`nr`) do mesmo curso e ano for menor, o site usa o da ampla e marca "ampla". O `dados.csv` não é alterado.
