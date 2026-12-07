// Leitura da lista de estudantes (PDF "Estudantes da Turma" do Professor Online / SED-SC)
// Guarda apenas o nome. Matrícula e data de enturmação são descartadas.
import { lerPdf } from "./pdfNotas.js";

const MINUSCULAS = new Set(["de", "da", "das", "do", "dos", "e", "di", "du", "van", "von"]);

// "ANA BEATRIZ SINDEAUX DOS SANTOS" -> "Ana Beatriz Sindeaux dos Santos"
export function nomeProprio(s) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

const LETRAS = /^[A-Za-zÀ-ÿ'’.-]+$/;

export async function extrairEstudantes(file) {
  let pages;
  try {
    pages = await lerPdf(file);
  } catch (e) {
    console.warn(e);
    return { erro: "Não consegui abrir este PDF (arquivo protegido ou corrompido)." };
  }
  if (!pages.some((p) => p.rows.length))
    return { erro: "Este PDF não tem texto legível (provavelmente é uma digitalização ou foto). Salve a lista como PDF direto do navegador, pelo Professor Online." };

  const texto = pages.map((p) => p.text).join("\n");
  // Sugestão de turma: "SÉRIE-201" ou "Turma: T201"
  let sugestao = null;
  let m = texto.match(/S[ÉE]RIE\s*-?\s*(\d{3})/i) || texto.match(/turma\s*[:\-–]?\s*T?\s?-?(\d{3})\b/i);
  if (m) sugestao = "T" + m[1];
  const disciplina = (texto.match(/S[ÉE]RIE\s*-?\s*\d{3}\s*-\s*([^\n]+?)\s*$/im) || [])[1] || "";

  const nomes = [];
  let esperado = 1;
  for (const p of pages) {
    for (const r of p.rows) {
      const tk = r.tk.map((t) => t.t);
      // Linha de estudante: número de ordem, nome em letras, e (opcional) matrícula numérica
      if (!/^\d{1,3}$/.test(tk[0] || "")) continue;
      const nome = [];
      for (let i = 1; i < tk.length; i++) {
        if (LETRAS.test(tk[i])) nome.push(tk[i]);
        else break;
      }
      if (nome.length < 2) continue;
      const num = parseInt(tk[0], 10);
      if (num !== esperado && nomes.length) continue; // ignora números fora de sequência (cabeçalhos, rodapés)
      nomes.push({ ordem: num, nome: nomeProprio(nome.join(" ")), on: true });
      esperado = num + 1;
    }
  }
  if (!nomes.length)
    return { erro: "Não encontrei a lista de estudantes neste PDF. O arquivo precisa ter uma linha por estudante, começando pelo número de ordem e o nome." };
  return { nomes, sugestao, disciplina: disciplina.trim() };
}
