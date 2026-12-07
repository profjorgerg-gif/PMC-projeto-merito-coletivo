import React, { useState } from "react";
import { doc, setDoc, deleteDoc } from "firebase/firestore";
import { db } from "./firebase.js";
import { ordemTurma, normCode } from "./ranking.js";
import { extrairEstudantes } from "./listaPdf.js";

// Listas de estudantes por turma (coleção privada "estudantes": só o professor lê e grava)
export default function Estudantes({ turmas, estudantes, avisar, msgErro }) {
  const codes = Object.keys(turmas).sort(ordemTurma);
  const [lidos, setLidos] = useState([]); // listas lidas de PDFs, aguardando confirmação
  const [status, setStatus] = useState(null);
  const [hover, setHover] = useState(false);
  const [aberta, setAberta] = useState(null);
  const [confirmar, setConfirmar] = useState(null);

  const enviar = async (files) => {
    const lista = [...files].filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
    if (!lista.length) { setStatus({ cls: "warn", t: "Escolha arquivos em PDF." }); return; }
    const novos = [];
    for (const f of lista) {
      setStatus({ cls: "", t: "Lendo " + f.name + "…" });
      const r = await extrairEstudantes(f);
      novos.push({ id: f.name + Date.now() + Math.random(), arquivo: f.name, ...r, turma: r.sugestao && turmas[r.sugestao] ? r.sugestao : "", saved: false });
    }
    setLidos((l) => [...novos, ...l]);
    const ok = novos.filter((n) => !n.erro).length;
    setStatus({ cls: ok ? "ok" : "warn", t: ok ? `${ok} lista(s) lida(s). Confira e escolha a turma de cada uma antes de gravar.` : "Nenhuma lista reconhecida." });
  };
  const alterar = (id, fn) => setLidos((ls) => ls.map((l) => (l.id === id ? fn(structuredClone(l)) : l)));
  const descartar = (id) => setLidos((ls) => ls.filter((l) => l.id !== id));

  const gravar = async (l) => {
    const nomes = l.nomes.filter((n) => n.on).map((n) => n.nome);
    try {
      await setDoc(doc(db, "estudantes", normCode(l.turma)), { turma: normCode(l.turma), nomes, arquivo: l.arquivo, atualizadoEm: new Date().toISOString() });
      alterar(l.id, (x) => ((x.saved = true), x));
      avisar(`Lista da ${l.turma} gravada: ${nomes.length} estudantes.`);
    } catch (e) { avisar(msgErro(e)); }
  };
  const remover = async (c) => {
    setConfirmar(null);
    try { await deleteDoc(doc(db, "estudantes", c)); avisar("Lista da " + c + " removida."); } catch (e) { avisar(msgErro(e)); }
  };
  const copiar = async (c) => {
    const t = (estudantes[c]?.nomes || []).join("; ");
    try { await navigator.clipboard.writeText(t); avisar("Nomes da " + c + " copiados."); } catch { avisar("Não foi possível copiar."); }
  };

  return (
    <section className="stack" style={{ gap: 24 }}>
      <div className="panel stack">
        <div className="stack" style={{ gap: 2 }}><span className="eyebrow">Importar por PDF</span><h2>Listas de estudantes</h2></div>
        <p className="note" style={{ margin: 0, maxWidth: "70ch" }}>Envie o PDF "Estudantes da Turma" do Professor Online. O sistema guarda apenas o nome de cada estudante (matrícula e data de enturmação são descartadas). Você indica a que turma a lista pertence. As listas só aparecem para o professor e são usadas nos certificados.</p>
        <label className={"drop" + (hover ? " hover" : "")} htmlFor="arquivo-lista"
          onDragOver={(e) => { e.preventDefault(); setHover(true); }} onDragLeave={() => setHover(false)}
          onDrop={(e) => { e.preventDefault(); setHover(false); enviar(e.dataTransfer.files); }}>
          <b>Arraste os PDFs das listas aqui</b><span className="muted">ou clique para escolher os arquivos</span>
          <input type="file" id="arquivo-lista" accept="application/pdf,.pdf" multiple onChange={(e) => { enviar(e.target.files); e.target.value = ""; }} />
        </label>
        {status && <div className={"status " + status.cls}>{status.t}</div>}
      </div>

      {lidos.map((l) => l.erro ? (
        <div key={l.id} className="result"><div className="status bad"><b>{l.arquivo}</b> — {l.erro}</div><div><button className="btn small" onClick={() => descartar(l.id)}>Fechar</button></div></div>
      ) : (
        <div key={l.id} className="result">
          <div className="head">
            <div className="stack" style={{ gap: 2 }}>
              <span className="eyebrow">{l.arquivo}{l.disciplina ? " · " + l.disciplina : ""}</span>
              <h3>{l.nomes.filter((n) => n.on).length} estudantes encontrados</h3>
            </div>
          </div>
          <div className="row">
            <label className="field" htmlFor={"lt-" + l.id}>Esta lista é da turma
              <select id={"lt-" + l.id} value={l.turma} onChange={(e) => alterar(l.id, (x) => ((x.turma = e.target.value), x))}>
                <option value="" disabled>Escolha…</option>{codes.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            {l.sugestao && <span className="note">O PDF indica a série {l.sugestao.slice(1)}; confira antes de gravar.</span>}
            {l.turma && estudantes[l.turma] && !l.saved && <span className="pill warn">A {l.turma} já tem lista com {estudantes[l.turma].nomes.length} nomes; ela será substituída</span>}
          </div>
          <details>
            <summary>Conferir nomes ({l.nomes.length})</summary>
            <div className="tblwrap" style={{ marginTop: 8, maxHeight: 360, overflow: "auto" }}><table>
              <thead><tr><th>Usar</th><th className="n">Nº</th><th>Nome</th></tr></thead>
              <tbody>{l.nomes.map((n, i) => (
                <tr key={i} className={n.on ? "" : "off"}>
                  <td><input type="checkbox" checked={n.on} aria-label={"Incluir " + n.nome} onChange={(e) => alterar(l.id, (x) => ((x.nomes[i].on = e.target.checked), x))} /></td>
                  <td className="n">{n.ordem}</td><td>{n.nome}</td>
                </tr>))}</tbody>
            </table></div>
          </details>
          <div className="row">
            {l.saved ? <span className="pill ok">Lista gravada</span>
              : <button className="btn primary" disabled={!l.turma} onClick={() => gravar(l)}>Gravar lista da turma {l.turma}</button>}
            <button className="btn small" onClick={() => descartar(l.id)}>Descartar</button>
            {!l.turma && <span className="note">Escolha a turma para gravar.</span>}
          </div>
        </div>
      ))}

      <div className="panel stack">
        <div className="stack" style={{ gap: 2 }}><span className="eyebrow">Cadastradas</span><h3>Listas por turma</h3></div>
        <div className="tblwrap"><table>
          <thead><tr><th>Turma</th><th className="n">Estudantes</th><th>Arquivo de origem</th><th /></tr></thead>
          <tbody>
            {codes.map((c) => {
              const e = estudantes[c];
              return (
                <React.Fragment key={c}>
                  <tr>
                    <td><b>{c}</b></td>
                    <td className="n">{e ? e.nomes.length : "—"}</td>
                    <td className="note">{e ? `${e.arquivo || "—"} · ${new Date(e.atualizadoEm).toLocaleDateString("pt-BR")}` : "sem lista"}</td>
                    <td>{e && <>
                      <button className="btn small" onClick={() => setAberta(aberta === c ? null : c)}>{aberta === c ? "Ocultar" : "Ver nomes"}</button>{" "}
                      <button className="btn small" onClick={() => copiar(c)}>Copiar</button>{" "}
                      <button className="btn small danger" onClick={() => setConfirmar(c)}>Remover</button>
                    </>}</td>
                  </tr>
                  {confirmar === c && (
                    <tr><td colSpan={4}><div className="confirmbar">Remover a lista de estudantes da {c}?
                      <button className="btn small danger" onClick={() => remover(c)}>Remover</button>
                      <button className="btn small" onClick={() => setConfirmar(null)}>Cancelar</button></div></td></tr>
                  )}
                  {aberta === c && e && (
                    <tr><td colSpan={4} style={{ whiteSpace: "normal" }}>
                      <ol style={{ margin: 0, paddingLeft: 24, columns: "3 220px", fontSize: 14 }}>{e.nomes.map((n, i) => <li key={i}>{n}</li>)}</ol>
                    </td></tr>
                  )}
                </React.Fragment>
              );
            })}
            {!codes.length && <tr><td colSpan={4} className="muted">Cadastre as turmas primeiro.</td></tr>}
          </tbody>
        </table></div>
      </div>
    </section>
  );
}
