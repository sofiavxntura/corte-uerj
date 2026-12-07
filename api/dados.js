// Lê e grava o dados.csv no Vercel Blob. Sem senha: quem abrir /admin pode editar.
// Para travar a edição sem mexer no código: variável de ambiente BLOQUEAR_EDICAO=1
const fs = require("fs");
const path = require("path");
const { get, put, list, del } = require("@vercel/blob");
const CURSOS = require("../cursos.json");

const ARQUIVOS = {
  dados: { arquivo: "dados.csv", cabecalho: "ano;curso;vaga;corte;vagas;chamados;rodou_ate" },
  questoes: { arquivo: "questoes.csv", cabecalho: "ano;materia;numero;tema;dificuldade" },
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

function validarQuestoes(bruto) {
  const cab = ARQUIVOS.questoes.cabecalho;
  const linhas = String(bruto).replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (linhas[0] !== cab) return { erro: `A primeira linha deve ser: ${cab}` };
  const vistos = new Set();
  for (let i = 1; i < linhas.length; i++) {
    const n = i + 1;
    const c = linhas[i].split(";");
    if (c.length !== 5) return { erro: `Linha ${n}: precisa de 5 campos separados por ;` };
    const [ano, materia, numero, tema, dif] = c;
    if (!/^20\d\d$/.test(ano)) return { erro: `Linha ${n}: ano inválido (${ano})` };
    if (materia.trim() === "" || materia.length > 40) return { erro: `Linha ${n}: matéria vazia ou longa demais` };
    if (!/^\d{1,2}$/.test(numero) || Number(numero) < 1) return { erro: `Linha ${n}: número da questão deve ser de 1 a 99` };
    if (tema.trim() === "" || tema.length > 80) return { erro: `Linha ${n}: tema vazio ou longo demais` };
    if (!["facil", "medio", "dificil", ""].includes(dif)) return { erro: `Linha ${n}: dificuldade deve ser facil, medio, dificil (ou vazia na Redação)` };
    if ((dif === "") !== (materia === "Redação")) return { erro: `Linha ${n}: só a Redação fica sem dificuldade` };
    const chave = `${ano}|${materia}|${numero}`;
    if (vistos.has(chave)) return { erro: `Linha ${n}: repetida (${ano}, ${materia}, ${numero})` };
    vistos.add(chave);
  }
  return { texto: linhas.join("\n") + "\n", linhas: linhas.length - 1 };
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
      const v = qual === "questoes" ? validarQuestoes(texto) : validar(texto);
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
