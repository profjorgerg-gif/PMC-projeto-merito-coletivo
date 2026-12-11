// Certificados de Mérito (1º, 2º e 3º lugar) em PDF, A4 paisagem, um por página
import { jsPDF } from "jspdf";
import faixa from "./faixa.jpg";
import { fmt } from "./ranking.js";

const NAVY = [22, 51, 111];
const INK = [20, 32, 58];
const MUTED = [61, 74, 102];
const CORES = {
  1: { borda: [184, 134, 11], ext: [212, 160, 23], int: [242, 207, 91], num: [107, 74, 0], rotulo: [138, 99, 0], nome: "ouro" },
  2: { borda: [125, 135, 151], ext: [154, 163, 178], int: [221, 226, 234], num: [63, 71, 86], rotulo: [79, 88, 104], nome: "prata" },
  3: { borda: [168, 100, 47], ext: [168, 100, 47], int: [226, 168, 116], num: [90, 47, 16], rotulo: [122, 64, 21], nome: "bronze" },
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function dataPorExtenso(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

async function imagemComoDataUrl(url) {
  const blob = await (await fetch(url)).blob();
  return await new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = erro;
    r.readAsDataURL(blob);
  });
}

function medalha(pdf, cx, cy, pos, c) {
  pdf.setFillColor(...NAVY);
  pdf.triangle(cx - 10, cy - 30, cx - 4, cy - 30, cx + 2, cy - 12, "F");
  pdf.triangle(cx - 10, cy - 30, cx - 4, cy - 12, cx + 2, cy - 12, "F");
  pdf.setFillColor(36, 71, 154);
  pdf.triangle(cx + 10, cy - 30, cx + 4, cy - 30, cx - 2, cy - 12, "F");
  pdf.triangle(cx + 10, cy - 30, cx + 4, cy - 12, cx - 2, cy - 12, "F");
  pdf.setFillColor(...c.ext); pdf.circle(cx, cy, 15, "F");
  pdf.setFillColor(...c.int); pdf.circle(cx, cy, 12.6, "F");
  pdf.setDrawColor(...c.borda); pdf.setLineWidth(0.5); pdf.setLineDashPattern([0.8, 0.9], 0);
  pdf.circle(cx, cy, 12.6, "S");
  pdf.setLineDashPattern([], 0);
  pdf.setFont("times", "bold"); pdf.setFontSize(26); pdf.setTextColor(...c.num);
  pdf.text(pos + "º", cx, cy + 3.4, { align: "center" });
}

function pagina(pdf, img, cert, opts, assin) {
  const W = 297, H = 210;
  const c = CORES[cert.pos] || CORES[3];
  // Moldura
  pdf.setFillColor(...NAVY); pdf.rect(0, 0, W, H, "F");
  pdf.setFillColor(255, 255, 255); pdf.rect(5.8, 5.8, W - 11.6, H - 11.6, "F");
  pdf.setDrawColor(...c.borda); pdf.setLineWidth(0.8); pdf.rect(6.2, 6.2, W - 12.4, H - 12.4, "S");
  pdf.setLineWidth(0.25); pdf.rect(8.6, 8.6, W - 17.2, H - 17.2, "S");

  // Cabeçalho oficial
  const bw = W - 2 * 16.4, bh = (bw * 146) / 1300;
  pdf.addImage(img, "JPEG", 16.4, 11, bw, bh);
  let y = 11 + bh + 7;

  pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(...c.rotulo);
  pdf.text(`PROJETO MÉRITO COLETIVO  ·  TURMA DESTAQUE DO ANO ${opts.ano}`, W / 2, y, { align: "center", charSpace: 0.6 });
  y += 10;
  pdf.setFont("times", "bold"); pdf.setFontSize(30); pdf.setTextColor(...NAVY);
  pdf.text("CERTIFICADO DE MÉRITO", W / 2, y, { align: "center", charSpace: 1 });
  y += 8;

  // Medalha + texto
  const yBloco = y + 6;
  medalha(pdf, 42, yBloco + 16, cert.pos, c);
  const x = 66, larg = W - x - 26;
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(12.5); pdf.setTextColor(...MUTED);
  pdf.text("Conferido à turma", x, yBloco + 4);
  pdf.setFont("times", "bold"); pdf.setFontSize(24); pdf.setTextColor(...INK);
  pdf.text(cert.turma, x + pdf.getStringUnitWidth("Conferido à turma ") * 12.5 * 0.3528 + 1, yBloco + 4.6);
  const texto = `pela conquista do ${cert.pos}º lugar no Ranking Oficial de Desempenho Coletivo ${opts.periodoTexto}, com média coletiva ${opts.periodo === "anual" ? "anual " : ""}de ${fmt(cert.media)}, na disciplina de Gestão de Pessoas do 2º ano do Curso Técnico em Administração Integrado – EMIEP ${opts.ano}.`;
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(12.5); pdf.setTextColor(...INK);
  const linhas = pdf.splitTextToSize(texto, larg);
  pdf.text(linhas, x, yBloco + 12, { lineHeightFactor: 1.4 });
  y = Math.max(yBloco + 36, yBloco + 12 + linhas.length * 6.2) + 4;

  // Estudantes
  const nomes = cert.nomes || [];
  pdf.setDrawColor(220, 210, 180); pdf.setLineWidth(0.25); pdf.line(26, y, W - 26, y);
  y += 5;
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(8.5); pdf.setTextColor(...c.rotulo);
  pdf.text("ESTUDANTES DA TURMA", 26, y, { charSpace: 0.5 });
  y += 5;
  if (!nomes.length) {
    pdf.setFont("helvetica", "italic"); pdf.setFontSize(10); pdf.setTextColor(...MUTED);
    pdf.text("Lista de estudantes não cadastrada para esta turma.", 26, y);
  } else {
    const cols = nomes.length <= 30 ? 3 : 4;
    const fonte = nomes.length <= 30 ? 10 : nomes.length <= 36 ? 9.5 : 8.5;
    const linhasPorCol = Math.ceil(nomes.length / cols);
    const lh = Math.min(4.7, (163 - y) / Math.max(1, linhasPorCol - 1)); // termina antes da assinatura
    const colW = (W - 52 - (cols - 1) * 6) / cols;
    pdf.setFont("helvetica", "normal"); pdf.setTextColor(...INK);
    nomes.forEach((n, i) => {
      const col = Math.floor(i / linhasPorCol), lin = i % linhasPorCol;
      const s = String(i + 1).padStart(2, "0") + ". " + n;
      let f = fonte;
      pdf.setFontSize(f);
      while (pdf.getTextWidth(s) > colW && f > 6.5) { f -= 0.25; pdf.setFontSize(f); }
      pdf.text(s, 26 + col * (colW + 6), y + lin * lh);
    });
  }

  // Rodapé: local/data e assinatura do professor regente
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(10.5); pdf.setTextColor(...MUTED);
  pdf.text(`Blumenau (SC), ${opts.dataExtenso}`, 26, 193);
  // Assinatura digitalizada (guardada na área privada do banco), apoiada sobre a linha
  if (assin) {
    const p = pdf.getImageProperties(assin);
    let aw = 42, ah = (aw * p.height) / p.width;
    if (ah > 24) { ah = 24; aw = (ah * p.width) / p.height; }
    pdf.addImage(assin, p.fileType, W - 26 - 45 - aw / 2, 187.5 - ah, aw, ah);
  }
  pdf.setDrawColor(...INK); pdf.setLineWidth(0.3); pdf.line(W - 26 - 90, 186, W - 26, 186);
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(11); pdf.setTextColor(...INK);
  pdf.text("Prof. Jorge Lima Cardoso", W - 26 - 45, 191, { align: "center" });
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9.5); pdf.setTextColor(...MUTED);
  pdf.text("Professor Regente · Gestão de Pessoas", W - 26 - 45, 196, { align: "center" });
}

/**
 * certs: [{ pos, turma, media, nomes: [...] }]
 * opts:  { periodo: "anual"|"t1"|"t2"|"t3", data: "AAAA-MM-DD", arquivo }
 */
export async function gerarCertificados(certs, opts) {
  const img = await imagemComoDataUrl(faixa);
  const assin = opts.assinatura || null;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const ano = opts.ano || 2026;
  const periodoTexto = opts.periodo === "anual" ? `do ano letivo de ${ano}` : `do ${opts.periodo[1]}º trimestre de ${ano}`;
  const o = { ...opts, ano, periodoTexto, dataExtenso: dataPorExtenso(opts.data) };
  certs.forEach((cert, i) => {
    if (i) pdf.addPage("a4", "landscape");
    pagina(pdf, img, cert, o, assin);
  });
  pdf.setProperties({ title: `Certificados de Mérito — Projeto Mérito Coletivo ${ano}`, author: "Prof. Jorge Lima Cardoso" });
  pdf.save(opts.arquivo || `Certificados_Merito_Coletivo_${ano}.pdf`);
}
