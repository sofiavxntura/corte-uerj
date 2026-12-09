// Lê e grava o dados.csv no Vercel Blob. Sem senha: quem abrir /admin pode editar.
// Para travar a edição sem mexer no código: variável de ambiente BLOQUEAR_EDICAO=1
const fs = require("fs");
const path = require("path");
const { get, put, list, del } = require("@vercel/blob");
const CURSOS = require("../cursos.json");

const ARQUIVOS = {
  dados: { arquivo: "dados.csv", cabecalho: "ano;curso;vaga;corte;vagas;chamados;rodou_ate" },
  novos: { arquivo: "novos.csv", cabecalho: "curso" },
  provas: { arquivo: "provas.csv", cabecalho: "ano;materia;url;gabarito" },
  questoes: { arquivo: "questoes.csv", cabecalho: "ano;materia;numero;tema;dificuldade;enunciado;gabarito;enunciado_img;gabarito_img" },
};
const CABECALHO = ARQUIVOS.dados.cabecalho;
const VAGAS = ["nr", "rp", "ni", "pcd", "res", "tot"];
const LIMITE_BYTES = 1500000;
const BACKUPS_GUARDADOS = 50;

function validar(bruto) {
  const linhas = String(bruto).replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (linhas[0] !== CABECALHO) return { erro: `A primeira linha deve ser: ${CABECALHO}` };
  const vistos = new Set();
  for (let i = 1; i < linhas.length; i++) {
    const n = i + 1;
    const c = linhas[i].split(";");
    if (c.length !== 7) return { erro: `Linha ${n}: precisa de 7 campos separados por ;` };
    const [ano, curso, vaga, corte, vagas, chamados, rodou] = c;
    if (!/^20\d\d$/.test(ano)) return { erro: `Linha ${n}: ano inválido (${ano})` };
    if (!Object.hasOwn(CURSOS, curso)) return { erro: `Linha ${n}: curso não existe no cursos.json (${curso})` };
    if (!VAGAS.includes(vaga)) return { erro: `Linha ${n}: vaga deve ser nr, rp, ni, pcd, res ou tot` };
    if (corte !== "" && corte !== "-") {
      const v = Number(corte.replace(",", "."));
      if (!/^\d{1,3}(,\d{1,2})?$/.test(corte) || v > 100) return { erro: `Linha ${n}: corte deve ser de 0 a 100 com vírgula, ou -` };
    }
    for (const [nome, valor] of [["vagas", vagas], ["chamados", chamados]]) {
      if (valor !== "" && !/^\d{1,6}$/.test(valor)) return { erro: `Linha ${n}: ${nome} deve ser um número inteiro` };
    }
    if (rodou.length > 60) return { erro: `Linha ${n}: texto de reclassificação longo demais` };
    const chave = `${ano}|${curso}|${vaga}`;
    if (vistos.has(chave)) return { erro: `Linha ${n}: repetida (${ano}, ${curso}, ${vaga})` };
    vistos.add(chave);
  }
  if (linhas.length < 2) return { erro: "O arquivo não tem nenhuma linha de dados." };
  return { texto: linhas.join("\n") + "\n", linhas: linhas.length - 1 };
}

const MATERIAS = require("../materias.json");
const CABS_ANTIGOS = ["ano;materia;numero;tema;dificuldade", "ano;materia;numero;tema;dificuldade;enunciado;gabarito"];

// leitor de CSV com ; e aspas (campos com quebra de linha ficam entre aspas)
function lerCsv(t) {
  const R = [];
  let r = [], c = "", q = false;
  t = String(t).replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch;
    } else if (ch === '"') q = true;
    else if (ch === ";") { r.push(c); c = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; r.push(c); c = ""; R.push(r); r = []; }
    else c += ch;
  }
  if (c !== "" || r.length) { r.push(c); R.push(r); }
  return R.filter((x) => x.length > 1 || x[0] !== "");
}
const campo = (s) => (/[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);

function validarQuestoes(bruto) {
  const cab = ARQUIVOS.questoes.cabecalho;
  const linhas = lerCsv(bruto);
  const j = (x) => x.join(";");
  if (!linhas.length || (j(linhas[0]) !== cab && !CABS_ANTIGOS.includes(j(linhas[0])))) return { erro: `A primeira linha deve ser: ${cab}` };
  const vistos = new Set();
  const saida = [cab];
  for (let i = 1; i < linhas.length; i++) {
    const n = i + 1;
    const c = linhas[i];
    if (c.length < 5 || c.length > 9) return { erro: `Linha ${n}: precisa de 5 a 9 campos (ano, matéria, número, tema, dificuldade, enunciado, gabarito, fotos do enunciado, fotos do gabarito)` };
    const [ano, materia, numero, tema, dif, enun = "", gab = "", eimg = "", gimg = ""] = c.map((x) => x.replace(/\r\n?/g, "\n"));
    if (!/^20\d\d$/.test(ano)) return { erro: `Linha ${n}: ano inválido (${ano})` };
    if (!MATERIAS.includes(materia)) return { erro: `Linha ${n}: matéria inválida (${materia}). Use: ${MATERIAS.join(", ")}` };
    if (!/^\d{1,2}$/.test(numero) || Number(numero) < 1) return { erro: `Linha ${n}: número da questão deve ser de 1 a 99` };
    const partes = tema.split("|").map((x) => x.trim());
    if (partes.length > 5 || partes.some((x) => x === "" || x.length > 80)) return { erro: `Linha ${n}: tema vazio ou longo demais (use | para separar até 5 temas, 80 caracteres cada)` };
    if (!["facil", "medio", "dificil", ""].includes(dif)) return { erro: `Linha ${n}: dificuldade deve ser facil, medio, dificil (ou vazia na Redação)` };
    if ((dif === "") !== (materia === "Redação")) return { erro: `Linha ${n}: só a Redação fica sem dificuldade` };
    if (enun.length > 4000) return { erro: `Linha ${n}: enunciado passa de 4000 caracteres` };
    if (gab.length > 3000) return { erro: `Linha ${n}: gabarito passa de 3000 caracteres` };
    for (const lista of [eimg, gimg]) {
      const fs = lista === "" ? [] : lista.split("|");
      if (fs.length > 6 || fs.some((x) => !/^[A-Za-z0-9._-]{1,80}\.(jpg|jpeg|png|webp|gif)$/i.test(x))) return { erro: `Linha ${n}: fotos inválidas (até 6 por campo; nomes de arquivos da pasta public/img, como 2025-fisica-q3.jpg)` };
    }
    const chave = `${ano}|${materia}|${numero}`;
    if (vistos.has(chave)) return { erro: `Linha ${n}: repetida (${ano}, ${materia}, ${numero})` };
    vistos.add(chave);
    saida.push([ano, materia, numero, partes.join("|"), dif, enun.trim(), gab.trim(), eimg, gimg].map(campo).join(";"));
  }
  return { texto: saida.join("\n") + "\n", linhas: saida.length - 1 };
}

function validarProvas(bruto) {
  const cab = ARQUIVOS.provas.cabecalho;
  const linhas = lerCsv(bruto);
  if (!linhas.length || (linhas[0].join(";") !== cab && linhas[0].join(";") !== "ano;materia;url")) return { erro: `A primeira linha deve ser: ${cab}` };
  const bom = (u) => u === "" || (/^https?:\/\/[^\s"<>]+$/.test(u) && u.length <= 500);
  const vistos = new Set();
  const saida = [cab];
  for (let i = 1; i < linhas.length; i++) {
    const n = i + 1;
    if (linhas[i].length < 3 || linhas[i].length > 4) return { erro: `Linha ${n}: precisa de 3 ou 4 campos (ano, matéria, link da prova, link do gabarito)` };
    const [ano, materia, url, gab = ""] = linhas[i].map((x) => x.trim());
    if (!/^20\d\d$/.test(ano)) return { erro: `Linha ${n}: ano inválido (${ano})` };
    if (!MATERIAS.includes(materia)) return { erro: `Linha ${n}: matéria inválida (${materia})` };
    if (!bom(url) || !bom(gab)) return { erro: `Linha ${n}: os links devem começar com http:// ou https://, sem espaços (máx. 500 caracteres)` };
    if (url === "" && gab === "") return { erro: `Linha ${n}: sem nenhum link` };
    const chave = `${ano}|${materia}`;
    if (vistos.has(chave)) return { erro: `Linha ${n}: repetida (${ano}, ${materia})` };
    vistos.add(chave);
    saida.push([ano, materia, url, gab].map(campo).join(";"));
  }
  return { texto: saida.join("\n") + "\n", linhas: saida.length - 1 };
}

function validarNovos(bruto) {
  const linhas = lerCsv(bruto);
  if (!linhas.length || linhas[0].join(";") !== "curso") return { erro: "A primeira linha deve ser: curso" };
  const vistos = new Set();
  const saida = ["curso"];
  for (let i = 1; i < linhas.length; i++) {
    const c = linhas[i].join(";").trim();
    if (!Object.hasOwn(CURSOS, c)) return { erro: `Linha ${i + 1}: curso desconhecido (${c})` };
    if (vistos.has(c)) return { erro: `Linha ${i + 1}: curso repetido` };
    vistos.add(c);
    saida.push(campo(c));
  }
  return { texto: saida.join("\n") + "\n", linhas: saida.length - 1 };
}

function doArquivo(cfg) {
  return fs.readFileSync(path.join(__dirname, "..", cfg.arquivo), "utf8");
}

async function lerBlob(cfg) {
  const r = await get(cfg.arquivo, { access: "private", useCache: false });
  if (r && r.statusCode === 200) return await new Response(r.stream).text();
  return null;
}

async function ler(cfg) {
  try {
    const t = await lerBlob(cfg);
    if (t) return { texto: t, origem: "blob" };
  } catch (e) {
    /* armazenamento ainda não conectado: usa o arquivo do projeto */
  }
  return { texto: doArquivo(cfg), origem: "arquivo" };
}

async function gravar(cfg, texto) {
  const nome = cfg.arquivo.replace(".csv", "");
  let atual = null;
  try { atual = await lerBlob(cfg); } catch (e) { /* sem armazenamento: o put abaixo explica */ }
  if (atual) {
    const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
    await put(`backup/${nome}-${carimbo}.csv`, atual, { access: "private", contentType: "text/csv; charset=utf-8" });
  }
  await put(cfg.arquivo, texto, { access: "private", allowOverwrite: true, contentType: "text/csv; charset=utf-8" });
  try {
    const { blobs } = await list({ prefix: `backup/${nome}-` });
    const sobra = blobs.map((b) => b.pathname).sort().slice(0, Math.max(0, blobs.length - BACKUPS_GUARDADOS));
    if (sobra.length) await del(sobra);
  } catch (e) { /* limpar backups antigos é opcional */ }
}

function corpo(req) {
  return new Promise((ok, falha) => {
    const partes = [];
    let total = 0;
    req.on("data", (p) => {
      total += p.length;
      if (total > LIMITE_BYTES) { falha(new Error("grande")); req.destroy(); return; }
      partes.push(p);
    });
    req.on("end", () => ok(Buffer.concat(partes).toString("utf8")));
    req.on("error", falha);
  });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const qual = new URL(req.url, "http://x").searchParams.get("arq") || "dados";
    if (!Object.hasOwn(ARQUIVOS, qual)) return res.status(400).json({ erro: "Arquivo desconhecido." });
    const cfg = ARQUIVOS[qual];
    if (req.method === "GET") {
      const { texto, origem } = await ler(cfg);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("X-Origem", origem);
      return res.status(200).send(texto);
    }
    if (req.method === "POST") {
      if (process.env.BLOQUEAR_EDICAO === "1") return res.status(403).json({ erro: "A edição está bloqueada." });
      let texto;
      try { texto = await corpo(req); } catch (e) { return res.status(413).json({ erro: "Arquivo grande demais." }); }
      const v = qual === "questoes" ? validarQuestoes(texto) : qual === "provas" ? validarProvas(texto) : qual === "novos" ? validarNovos(texto) : validar(texto);
      if (v.erro) return res.status(400).json({ erro: v.erro });
      try {
        await gravar(cfg, v.texto);
      } catch (e) {
        return res.status(500).json({ erro: "Não consegui salvar. O Vercel Blob está conectado ao projeto? " + (e && e.message ? e.message : "") });
      }
      return res.status(200).json({ ok: true, linhas: v.linhas });
    }
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ erro: "Método não permitido." });
  } catch (e) {
    return res.status(500).json({ erro: "Erro inesperado." });
  }
};
module.exports.validar = validar;
module.exports.validarQuestoes = validarQuestoes;
module.exports.validarProvas = validarProvas;
module.exports.validarNovos = validarNovos;
