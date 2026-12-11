import React, { useEffect, useMemo, useState } from "react";
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";
import { db } from "./firebase.js";
import { PER, fmt, classificar } from "./ranking.js";
import { gerarCertificados } from "./certificadoPdf.js";
import { tratarAssinatura, girarCanvas, canvasParaPng } from "./assinaturaImagem.js";

const hojeLocal = () => new Date().toLocaleDateString("sv-SE"); // AAAA-MM-DD

// Emissão automática dos certificados do pódio (1º, 2º e 3º lugar), um por turma premiada
export default function Certificados({ turmas, estudantes, avisar, ano = 2026 }) {
  const [periodo, setPeriodo] = useState("anual");
  const [data, setData] = useState(hojeLocal());
  const [gerando, setGerando] = useState(false);
  const [assinatura, setAssinatura] = useState(null); // data URL da imagem, só do professor
  const [assinStatus, setAssinStatus] = useState("carregando");

  useEffect(() => {
    getDoc(doc(db, "privado", "assinatura"))
      .then(async (d) => {
        let img = d.exists() ? d.data().imagem || null : null;
        // Foto gravada sem tratamento (JPG com o papel): trata e regrava automaticamente
        if (img && !img.startsWith("data:image/png")) {
          try {
            const blob = await (await fetch(img)).blob();
            img = canvasParaPng(await tratarAssinatura(blob));
            await setDoc(doc(db, "privado", "assinatura"), { imagem: img, em: new Date().toISOString(), tratadaAutomaticamente: true });
          } catch (e) { console.warn(e); }
        }
        setAssinatura(img); setAssinStatus("ok");
      })
      .catch((e) => { console.warn(e); setAssinStatus("erro"); });
  }, []);

  // Rascunho: a imagem tratada fica na tela para conferir (e girar) antes de gravar
  const [rascunho, setRascunho] = useState(null); // { canvas, url }
  const [tratando, setTratando] = useState(false);
  const mostrar = (canvas) => setRascunho({ canvas, url: canvasParaPng(canvas) });
  const enviarAssinatura = async (file) => {
    if (!file) return;
    if (!/^image\//.test(file.type)) { avisar("Use uma imagem (foto JPG ou PNG)."); return; }
    setTratando(true);
    try { mostrar(await tratarAssinatura(file)); }
    catch (e) { console.warn(e); avisar(e && e.message === "sem-traco" ? "Não encontrei a assinatura na imagem. Tente uma foto com mais luz e o papel ocupando a tela." : "Não consegui abrir esta imagem."); }
    setTratando(false);
  };
  const girar = (graus) => rascunho && mostrar(girarCanvas(rascunho.canvas, graus));
  const salvarAssinatura = async () => {
    try {
      await setDoc(doc(db, "privado", "assinatura"), { imagem: rascunho.url, em: new Date().toISOString() });
      setAssinatura(rascunho.url); setRascunho(null); avisar("Assinatura gravada.");
    } catch (e) { console.warn(e); avisar("Não foi possível gravar a assinatura. Confira as regras do Firestore."); }
  };
  const removerAssinatura = async () => {
    try { await deleteDoc(doc(db, "privado", "assinatura")); setAssinatura(null); avisar("Assinatura removida."); }
    catch (e) { console.warn(e); avisar("Não foi possível remover agora."); }
  };

  const podio = useMemo(() => classificar(turmas, periodo).com.filter((x) => x.pos <= 3), [turmas, periodo]);
  const certs = podio.map((x) => ({ pos: x.pos, turma: x.code, media: x.v, nomes: estudantes[x.code]?.nomes || [] }));
  const semLista = certs.filter((c) => !c.nomes.length).map((c) => c.turma);
  const empate = podio.some((x, i) => i && x.pos === podio[i - 1].pos);

  const gerar = async (lista, nome) => {
    if (!data) { avisar("Informe a data de emissão."); return; }
    setGerando(true);
    try { await gerarCertificados(lista, { periodo, data, arquivo: nome, assinatura, ano }); }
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
          <button className="btn primary" disabled={!certs.length || gerando} onClick={() => gerar(certs, `Certificados_Merito_Coletivo_${periodo === "anual" ? "Anual" : periodo.toUpperCase()}_${ano}.pdf`)}>
            {gerando ? "Gerando…" : `Gerar ${certs.length} certificado${certs.length === 1 ? "" : "s"} (PDF)`}
          </button>
        </div>
        {periodo === "anual" && <p className="note" style={{ margin: 0 }}>A classificação anual usa a média dos trimestres já lançados. Para o certificado final, lance o 3º trimestre antes de emitir.</p>}
        {empate && <div className="status warn">Há empate no pódio: as turmas empatadas recebem certificado da mesma colocação.</div>}
        {semLista.length > 0 && <div className="status warn">Sem lista de estudantes: {semLista.join(", ")}. Importe a lista na aba Estudantes; sem ela, o certificado sai sem os nomes.</div>}
      </div>

      <div className="panel stack">
        <div className="stack" style={{ gap: 2 }}><span className="eyebrow">Assinatura do professor regente</span><h3>Assinatura digitalizada</h3></div>
        <p className="note" style={{ margin: 0, maxWidth: "72ch" }}>Envie uma foto da assinatura feita no papel. O sistema tira o fundo, passa o traço para preto e recorta. Confira, gire se precisar e grave. Ela fica guardada na área privada do banco (só a sua conta acessa) e entra sobre a linha de assinatura de cada certificado.</p>
        <div className="row" style={{ alignItems: "center" }}>
          {assinStatus === "carregando" ? <span className="note">Carregando…</span>
            : assinatura ? <img src={assinatura} alt="Assinatura cadastrada" style={{ height: 64, background: "#ffffff", border: "1px solid var(--line)", borderRadius: 8, padding: 6 }} />
            : <span className="pill warn">Nenhuma assinatura cadastrada; os certificados saem só com a linha</span>}
          <label className="btn small" htmlFor="assin-arquivo" style={{ cursor: "pointer" }}>{tratando ? "Tratando…" : assinatura ? "Trocar imagem" : "Enviar imagem"}
            <input type="file" id="assin-arquivo" accept="image/*" hidden onChange={(e) => { enviarAssinatura(e.target.files[0]); e.target.value = ""; }} />
          </label>
          {assinatura && <button className="btn small danger" onClick={removerAssinatura}>Remover</button>}
        </div>
        {rascunho && (
          <div className="result">
            <span className="eyebrow">Confira antes de gravar</span>
            <div style={{ background: "#ffffff", border: "1px solid var(--line)", borderRadius: 8, padding: 12, display: "flex", justifyContent: "center" }}>
              <img src={rascunho.url} alt="Assinatura tratada" style={{ maxHeight: 140, maxWidth: "100%" }} />
            </div>
            <div className="row">
              <button className="btn small" onClick={() => girar(-90)} aria-label="Girar para a esquerda">↺ Girar</button>
              <button className="btn small" onClick={() => girar(90)} aria-label="Girar para a direita">↻ Girar</button>
              <button className="btn primary" onClick={salvarAssinatura}>Gravar esta assinatura</button>
              <button className="btn small" onClick={() => setRascunho(null)}>Cancelar</button>
            </div>
          </div>
        )}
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
                <td><button className="btn small" disabled={gerando} onClick={() => gerar([c], `Certificado_${c.pos}lugar_${c.turma}_${ano}.pdf`)}>Só este</button></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </section>
  );
}
