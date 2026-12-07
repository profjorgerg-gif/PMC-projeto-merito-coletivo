import React, { useMemo, useState } from "react";
import { PER, fmt, classificar } from "./ranking.js";
import { gerarCertificados } from "./certificadoPdf.js";

const hojeLocal = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD

// Emissão automática dos certificados do pódio (1º, 2º e 3º lugar), um por turma premiada
export default function Certificados({ turmas, estudantes, avisar }) {
  const [periodo, setPeriodo] = useState("anual");
  const [data, setData] = useState(hojeLocal());
  const [gerando, setGerando] = useState(false);

  const podio = useMemo(() => classificar(turmas, periodo).com.filter((x) => x.pos <= 3), [turmas, periodo]);
  const certs = podio.map((x) => ({ pos: x.pos, turma: x.code, media: x.v, nomes: estudantes[x.code]?.nomes || [] }));
  const semLista = certs.filter((c) => !c.nomes.length).map((c) => c.turma);
  const empate = podio.some((x, i) => i && x.pos === podio[i - 1].pos);

  const gerar = async (lista, nome) => {
    if (!data) { avisar("Informe a data de emissão."); return; }
    setGerando(true);
    try { await gerarCertificados(lista, { periodo, data, arquivo: nome }); }
    catch (e) { console.warn(e); avisar("Não foi possível gerar os certificados agora."); }
    setGerando(false);
  };

  return (
    <section className="stack" style={{ gap: 24 }}>
      <div className="panel stack">
        <div className="stack" style={{ gap: 2 }}><span className="eyebrow">Emissão em PDF</span><h2>Certificados de Mérito</h2></div>
        <p className="note" style={{ margin: 0, maxWidth: "72ch" }}>Os certificados são preenchidos com as turmas do pódio, a média coletiva e a lista de estudantes de cada turma. Cada certificado sai em uma página A4 paisagem, com o cabeçalho oficial e a assinatura do professor regente.</p>
        <div className="row" style={{ alignItems: "end" }}>
          <label className="field" htmlFor="cert-periodo">Classificação
            <select id="cert-periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
              <option value="anual">Anual (Turma Destaque do Ano)</option>
              {["t1", "t2", "t3"].map((k) => <option key={k} value={k}>{PER[k]}</option>)}
            </select>
          </label>
          <label className="field" htmlFor="cert-data">Data de emissão
            <input type="date" id="cert-data" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <button className="btn primary" disabled={!certs.length || gerando} onClick={() => gerar(certs, `Certificados_Merito_Coletivo_${periodo === "anual" ? "Anual" : periodo.toUpperCase()}_2026.pdf`)}>
            {gerando ? "Gerando…" : `Gerar ${certs.length} certificado${certs.length === 1 ? "" : "s"} (PDF)`}
          </button>
        </div>
        {periodo === "anual" && <p className="note" style={{ margin: 0 }}>A classificação anual usa a média dos trimestres já lançados. Para o certificado final, lance o 3º trimestre antes de emitir.</p>}
        {empate && <div className="status warn">Há empate no pódio: as turmas empatadas recebem certificado da mesma colocação.</div>}
        {semLista.length > 0 && <div className="status warn">Sem lista de estudantes: {semLista.join(", ")}. Importe a lista na aba Estudantes; sem ela, o certificado sai sem os nomes.</div>}
      </div>

      <div className="panel stack">
        <div className="stack" style={{ gap: 2 }}><span className="eyebrow">{periodo === "anual" ? "Classificação anual parcial" : PER[periodo]}</span><h3>Turmas premiadas</h3></div>
        {!certs.length ? <p className="note">Ainda não há médias lançadas para este período.</p> : (
          <div className="tblwrap"><table>
            <thead><tr><th className="n">Lugar</th><th>Turma</th><th className="n">Média</th><th className="n">Estudantes</th><th /></tr></thead>
            <tbody>{certs.map((c) => (
              <tr key={c.turma}>
                <td className="n"><span className={"pill" + (c.pos === 1 ? " gold" : "")}>{c.pos}º</span></td>
                <td><b>{c.turma}</b></td>
                <td className="n">{fmt(c.media)}</td>
                <td className="n">{c.nomes.length || <span className="pill warn">sem lista</span>}</td>
                <td><button className="btn small" disabled={gerando} onClick={() => gerar([c], `Certificado_${c.pos}lugar_${c.turma}_2026.pdf`)}>Só este</button></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </section>
  );
}
