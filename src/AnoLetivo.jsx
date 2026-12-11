import React, { useEffect, useState } from "react";
import { fmt, PER } from "./ranking.js";
import { baixarBackup, baixarExcel, encerrarAno, lerArquivoBackup, restaurarBackup, lerHistorico } from "./backup.js";

// Backup completo, encerramento do ano letivo, restauração e histórico dos anos encerrados
export default function AnoLetivo({ turmas, estudantes, config, avisar, msgErro }) {
  const ano = config.ano || 2026;
  const nTurmas = Object.keys(turmas).length;
  const nListas = Object.keys(estudantes).length;
  const nAlunos = Object.values(estudantes).reduce((s, e) => s + (e.nomes?.length || 0), 0);
  const lancadas = Object.values(turmas).reduce((s, t) => s + ["t1", "t2", "t3"].filter((k) => typeof t.notas?.[k] === "number").length, 0);

  const [ocupado, setOcupado] = useState("");
  const [baixou, setBaixou] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [arquivo, setArquivo] = useState(null); // backup lido, aguardando confirmação
  const [historico, setHistorico] = useState(null);
  const [aberto, setAberto] = useState(null);

  const carregarHistorico = () => lerHistorico().then(setHistorico).catch((e) => { console.warn(e); setHistorico([]); });
  useEffect(() => { carregarHistorico(); }, []);

  const acao = async (nome, fn) => {
    setOcupado(nome);
    try { await fn(); } catch (e) { avisar(e && e.message && !e.code ? e.message : msgErro(e)); }
    setOcupado("");
  };

  const encerrar = () => acao("encerrar", async () => {
    const a = await encerrarAno();
    setConfirmar(false); setBaixou(false);
    avisar(`Ano letivo ${a} encerrado. A plataforma está pronta para ${a + 1}.`);
    carregarHistorico();
  });

  const escolherArquivo = (f) => {
    if (!f) return;
    lerArquivoBackup(f).then((j) => setArquivo({ nome: f.name, j })).catch((e) => avisar(e.message));
  };
  const restaurar = () => acao("restaurar", async () => {
    const r = await restaurarBackup(arquivo.j);
    setArquivo(null);
    avisar(`Backup restaurado: ${r.turmas} turma(s), ${r.listas} lista(s) de estudantes${r.anos ? `, ${r.anos} ano(s) do histórico` : ""}.`);
    carregarHistorico();
  });

  return (
    <section className="stack" style={{ gap: 24 }}>
      <div className="stack" style={{ gap: 4 }}>
        <span className="eyebrow">Ano letivo {ano}</span>
        <h2>Backup e ano letivo</h2>
        <p className="note" style={{ margin: 0, maxWidth: "72ch" }}>Hoje a plataforma tem {nTurmas} turma(s), {lancadas} média(s) trimestral(is) lançada(s) e {nListas} lista(s) de estudantes ({nAlunos} nomes).</p>
      </div>

      <div className="anoletivo">
        <div className="panel stack">
          <h3>1. Baixar o backup completo</h3>
          <p className="note" style={{ margin: 0 }}>Arquivo com todos os dados: turmas e médias de cada trimestre, listas de estudantes, assinatura, configuração e histórico dos anos anteriores. Guarde em local seguro (Google Drive, pen drive).</p>
          <div className="stack" style={{ gap: 8, justifyItems: "start" }}>
            <button className="btn primary" disabled={!!ocupado} onClick={() => acao("backup", async () => { await baixarBackup(); setBaixou(true); avisar("Backup baixado."); })}>{ocupado === "backup" ? "Preparando…" : "Baixar backup (.json)"}</button>
            <button className="btn" disabled={!!ocupado || !nTurmas} onClick={() => acao("excel", () => baixarExcel(turmas, estudantes, ano))}>{ocupado === "excel" ? "Gerando…" : "Baixar Excel dos resultados"}</button>
          </div>
          <p className="note" style={{ margin: 0 }}>Recomendado também: gerar o relatório em PDF (aba Ranking) e os certificados (aba Certificados) para o arquivo da escola.</p>
        </div>

        <div className="panel stack">
          <h3>2. Encerrar o ano letivo</h3>
          <p className="note" style={{ margin: 0 }}>Zera as médias de todas as turmas e apaga as listas de estudantes, deixando a plataforma pronta para {ano + 1}. O resumo do ano (médias e classificação de cada período) vai para o Histórico, logo abaixo. <b>Turmas cadastradas, assinatura e histórico são mantidos.</b></p>
          <label className="row" htmlFor="ja-baixei" style={{ gap: 10, cursor: "pointer" }}>
            <input type="checkbox" id="ja-baixei" checked={baixou} onChange={(e) => setBaixou(e.target.checked)} style={{ width: 20, height: 20 }} />
            <span>Já baixei e guardei o backup deste ano</span>
          </label>
          {!confirmar ? (
            <div><button className="btn danger-solid" disabled={!baixou || !!ocupado || !nTurmas} onClick={() => setConfirmar(true)}>Encerrar ano letivo e zerar</button></div>
          ) : (
            <div className="confirmbar">Encerrar o ano letivo {ano} agora? Esta ação não pode ser desfeita, a não ser restaurando o backup.
              <button className="btn small danger" disabled={!!ocupado} onClick={encerrar}>{ocupado === "encerrar" ? "Encerrando…" : `Encerrar ${ano}`}</button>
              <button className="btn small" onClick={() => setConfirmar(false)}>Cancelar</button>
            </div>
          )}
        </div>

        <div className="panel stack">
          <h3>3. Restaurar um backup</h3>
          <p className="note" style={{ margin: 0 }}>Recoloca na plataforma os dados de um arquivo de backup (.json), por exemplo para desfazer um encerramento ou consultar um ano anterior. Turmas e listas com o mesmo código são substituídas.</p>
          <label className="btn small" htmlFor="arq-backup" style={{ cursor: "pointer", justifySelf: "start" }}>{arquivo ? arquivo.nome : "Escolher arquivo"}
            <input type="file" id="arq-backup" accept=".json,application/json" hidden onChange={(e) => { escolherArquivo(e.target.files[0]); e.target.value = ""; }} />
          </label>
          {arquivo && (
            <div className="status">Backup do ano {arquivo.j.ano}, gerado em {new Date(arquivo.j.geradoEm).toLocaleString("pt-BR")}: {Object.keys(arquivo.j.turmas || {}).length} turma(s), {Object.keys(arquivo.j.estudantes || {}).length} lista(s) de estudantes.</div>
          )}
          <div className="row">
            <button className="btn" disabled={!arquivo || !!ocupado} onClick={restaurar}>{ocupado === "restaurar" ? "Restaurando…" : "Restaurar backup"}</button>
            {arquivo && <button className="btn small" onClick={() => setArquivo(null)}>Cancelar</button>}
          </div>
        </div>
      </div>

      <div className="panel stack">
        <div className="stack" style={{ gap: 2 }}><span className="eyebrow">Anos encerrados</span><h3>Histórico</h3></div>
        {historico === null ? <p className="note">Carregando…</p> : !historico.length ? <p className="note">Nenhum ano encerrado ainda. Ao encerrar {ano}, o resumo aparece aqui.</p> : (
          <div className="stack" style={{ gap: 10 }}>
            {historico.map((h) => {
              const pod = (h.ranking?.anual || []).filter((x) => x.pos <= 3);
              return (
                <div key={h.ano} className="result">
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <div className="stack" style={{ gap: 2 }}>
                      <h3>Ano letivo {h.ano}</h3>
                      <span className="note">Encerrado em {new Date(h.encerradoEm).toLocaleDateString("pt-BR")} · Pódio anual: {pod.map((x) => `${x.pos}º ${x.turma} (${fmt(x.media)})`).join(" · ") || "sem médias"}</span>
                    </div>
                    <button className="btn small" onClick={() => setAberto(aberto === h.ano ? null : h.ano)}>{aberto === h.ano ? "Ocultar" : "Ver classificação"}</button>
                  </div>
                  {aberto === h.ano && (
                    <div className="tblwrap"><table>
                      <thead><tr><th>Turma</th>{["t1", "t2", "t3", "anual"].map((p) => <th key={p} className="n">{p === "anual" ? "Anual" : PER[p]}</th>)}</tr></thead>
                      <tbody>{Object.keys(h.turmas || {}).sort((a, b) => a.localeCompare(b, "pt", { numeric: true })).map((c) => (
                        <tr key={c}><td><b>{c}</b></td>{["t1", "t2", "t3", "anual"].map((p) => {
                          const x = (h.ranking?.[p] || []).find((y) => y.turma === c);
                          return <td key={p} className="n">{x ? `${fmt(x.media)} · ${x.pos}º` : "—"}</td>;
                        })}</tr>))}</tbody>
                    </table></div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
