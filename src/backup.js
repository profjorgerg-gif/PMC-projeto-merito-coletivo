// Backup, encerramento do ano letivo e restauração (Firestore)
import { collection, doc, getDoc, getDocs, writeBatch } from "firebase/firestore";
import * as XLSX from "xlsx";
import { db } from "./firebase.js";
import { TRI, PER, anual, valorDe, classificar, ordemTurma } from "./ranking.js";

export const FORMATO = "merito-coletivo-backup";

function baixar(conteudo, nome, tipo) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const carimbo = () => {
  const d = new Date();
  return d.toLocaleDateString("sv-SE") + "_" + String(d.getHours()).padStart(2, "0") + "h" + String(d.getMinutes()).padStart(2, "0");
};

// Lê tudo o que a plataforma guarda
export async function lerTudo() {
  const [tSnap, eSnap, pSnap, cfg] = await Promise.all([
    getDocs(collection(db, "turmas")),
    getDocs(collection(db, "estudantes")),
    getDocs(collection(db, "privado")),
    getDoc(doc(db, "config", "geral")),
  ]);
  const turmas = {}; tSnap.forEach((d) => (turmas[d.id] = d.data()));
  const estudantes = {}; eSnap.forEach((d) => (estudantes[d.id] = d.data()));
  const historico = {}; let assinatura = null;
  pSnap.forEach((d) => {
    if (d.id.startsWith("historico_")) historico[d.id] = d.data();
    if (d.id === "assinatura") assinatura = d.data();
  });
  return { turmas, estudantes, historico, assinatura, config: cfg.exists() ? cfg.data() : {} };
}

export async function baixarBackup() {
  const dados = await lerTudo();
  const ano = dados.config.ano || 2026;
  const backup = { formato: FORMATO, versao: 1, geradoEm: new Date().toISOString(), ano, ...dados };
  baixar(JSON.stringify(backup, null, 2), `Backup_Merito_Coletivo_${ano}_${carimbo()}.json`, "application/json");
  return backup;
}

// Ranking completo de um conjunto de turmas, por período
export function resumoRanking(turmas) {
  const t = {};
  Object.entries(turmas).forEach(([c, x]) => (t[c] = { codigo: c, notas: { t1: null, t2: null, t3: null, ...(x.notas || {}) } }));
  const r = {};
  ["t1", "t2", "t3", "anual"].forEach((p) => {
    const { com } = classificar(t, p);
    r[p] = com.map((x) => ({ pos: x.pos, turma: x.code, media: x.v }));
  });
  return r;
}

export async function baixarExcel(turmas, estudantes, ano) {
  const codes = Object.keys(turmas).sort(ordemTurma);
  const ps = ["t1", "t2", "t3", "anual"];
  const R = {};
  ps.forEach((p) => { R[p] = {}; classificar(turmas, p).com.forEach((x) => (R[p][x.code] = x.pos)); });
  const num = (v) => (v == null ? "" : Math.round(v * 100) / 100);

  const quadro = codes.map((c) => {
    const linha = { Turma: c };
    ps.forEach((p) => {
      const nome = p === "anual" ? "Anual (parcial)" : PER[p];
      linha["Média " + nome] = num(valorDe(turmas[c], p));
      linha["Posição " + nome] = R[p][c] ? R[p][c] + "º" : "";
    });
    linha["Trimestres lançados"] = anual(turmas[c]).n;
    linha["Estudantes cadastrados"] = estudantes[c]?.nomes?.length || "";
    return linha;
  });
  const anualRank = classificar(turmas, "anual").com.map((x) => ({ Posição: x.pos + "º", Turma: x.code, "Média anual parcial": num(x.v), "Trimestres lançados": anual(x.t).n }));
  const alunos = [];
  codes.forEach((c) => (estudantes[c]?.nomes || []).forEach((n, i) => alunos.push({ Turma: c, "Nº": i + 1, Nome: n })));

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(anualRank); ws1["!cols"] = [{ wch: 10 }, { wch: 10 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, ws1, "Classificação anual");
  const ws2 = XLSX.utils.json_to_sheet(quadro); ws2["!cols"] = Object.keys(quadro[0] || { Turma: 1 }).map((k) => ({ wch: Math.max(10, k.length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws2, "Quadro geral");
  if (alunos.length) {
    const ws3 = XLSX.utils.json_to_sheet(alunos); ws3["!cols"] = [{ wch: 8 }, { wch: 6 }, { wch: 44 }];
    XLSX.utils.book_append_sheet(wb, ws3, "Estudantes");
  }
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  baixar(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Resultados_Merito_Coletivo_${ano}_${carimbo()}.xlsx`);
}

// Encerra o ano: guarda o resumo no Histórico, zera as médias, apaga as listas de estudantes e avança o ano.
// Mantém: turmas cadastradas, assinatura e histórico.
export async function encerrarAno() {
  const dados = await lerTudo();
  const ano = dados.config.ano || 2026;
  const b = writeBatch(db);
  b.set(doc(db, "privado", "historico_" + ano), {
    ano,
    encerradoEm: new Date().toISOString(),
    turmas: Object.fromEntries(Object.entries(dados.turmas).map(([c, x]) => [c, { notas: x.notas || {} }])),
    ranking: resumoRanking(dados.turmas),
    estudantes: Object.fromEntries(Object.entries(dados.estudantes).map(([c, x]) => [c, (x.nomes || []).length])),
  });
  Object.keys(dados.turmas).forEach((c) => b.set(doc(db, "turmas", c), { codigo: c, notas: { t1: null, t2: null, t3: null }, fontes: {} }));
  Object.keys(dados.estudantes).forEach((c) => b.delete(doc(db, "estudantes", c)));
  b.set(doc(db, "config", "geral"), { ...dados.config, ano: ano + 1, atualizadoEm: null });
  await b.commit();
  return ano;
}

// Lê e confere um arquivo de backup
export async function lerArquivoBackup(file) {
  let j;
  try { j = JSON.parse(await file.text()); } catch { throw new Error("O arquivo não é um backup válido (.json)."); }
  if (!j || j.formato !== FORMATO || typeof j.turmas !== "object") throw new Error("Este arquivo não é um backup do Projeto Mérito Coletivo.");
  return j;
}

// Restaura: turmas e listas com o mesmo código são substituídas; as demais ficam como estão.
export async function restaurarBackup(j, { incluirConfig = true } = {}) {
  const ops = [];
  Object.entries(j.turmas || {}).forEach(([c, x]) => ops.push(["set", doc(db, "turmas", c), { codigo: c, notas: { t1: null, t2: null, t3: null, ...(x.notas || {}) }, fontes: x.fontes || {} }]));
  Object.entries(j.estudantes || {}).forEach(([c, x]) => ops.push(["set", doc(db, "estudantes", c), x]));
  Object.entries(j.historico || {}).forEach(([id, x]) => { if (id.startsWith("historico_")) ops.push(["set", doc(db, "privado", id), x]); });
  if (j.assinatura && j.assinatura.imagem) ops.push(["set", doc(db, "privado", "assinatura"), j.assinatura]);
  if (incluirConfig && j.config) ops.push(["set", doc(db, "config", "geral"), j.config]);
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    ops.slice(i, i + 400).forEach(([, ref, data]) => b.set(ref, data));
    await b.commit();
  }
  return {
    turmas: Object.keys(j.turmas || {}).length,
    listas: Object.keys(j.estudantes || {}).length,
    anos: Object.keys(j.historico || {}).length,
  };
}

export async function lerHistorico() {
  const s = await getDocs(collection(db, "privado"));
  const h = [];
  s.forEach((d) => { if (d.id.startsWith("historico_")) h.push(d.data()); });
  return h.sort((a, b) => b.ano - a.ano);
}

export const TRIS = TRI;
