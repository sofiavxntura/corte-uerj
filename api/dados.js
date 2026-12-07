// Lê e grava o dados.csv no Vercel Blob. Sem senha: quem abrir /admin pode editar.
// Para travar a edição sem mexer no código: variável de ambiente BLOQUEAR_EDICAO=1
const fs = require("fs");
const path = require("path");
const { get, put, list, del } = require("@vercel/blob");
const CURSOS = require("../cursos.json");

const ARQUIVO = "dados.csv";
const CABECALHO = "ano;curso;vaga;corte;vagas;chamados;rodou_ate";
const VAGAS = ["nr", "rp", "ni", "pcd", "tot"];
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
    if (!VAGAS.includes(vaga)) return { erro: `Linha ${n}: vaga deve ser nr, rp, ni, pcd ou tot (curso todo)` };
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

function doArquivo() {
  return fs.readFileSync(path.join(__dirname, "..", "dados.csv"), "utf8");
}

async function lerBlob() {
  const r = await get(ARQUIVO, { access: "private", useCache: false });
  if (r && r.statusCode === 200) return await new Response(r.stream).text();
  return null;
}

async function ler() {
  try {
    const t = await lerBlob();
    if (t) return { texto: t, origem: "blob" };
  } catch (e) {
    /* armazenamento ainda não conectado: usa o arquivo do projeto */
  }
  return { texto: doArquivo(), origem: "arquivo" };
}

async function gravar(texto) {
  let atual = null;
  try { atual = await lerBlob(); } catch (e) { /* sem armazenamento: o put abaixo explica */ }
  if (atual) {
    const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
    await put(`backup/dados-${carimbo}.csv`, atual, { access: "private", contentType: "text/csv; charset=utf-8" });
  }
  await put(ARQUIVO, texto, { access: "private", allowOverwrite: true, contentType: "text/csv; charset=utf-8" });
  try {
    const { blobs } = await list({ prefix: "backup/" });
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
    if (req.method === "GET") {
      const { texto, origem } = await ler();
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("X-Origem", origem);
      return res.status(200).send(texto);
    }
    if (req.method === "POST") {
      if (process.env.BLOQUEAR_EDICAO === "1") return res.status(403).json({ erro: "A edição está bloqueada." });
      let texto;
      try { texto = await corpo(req); } catch (e) { return res.status(413).json({ erro: "Arquivo grande demais." }); }
      const v = validar(texto);
      if (v.erro) return res.status(400).json({ erro: v.erro });
      try {
        await gravar(v.texto);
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
